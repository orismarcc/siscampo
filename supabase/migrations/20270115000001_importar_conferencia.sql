-- Importar planilha: conferir antes e gravar tudo de uma vez. Só funções novas; nenhuma tabela muda.
-- As duas rodam com a permissão de quem chama e recusam quem não é do escritório.

-- 1. Só consulta. Para cada linha: o produtor já existe (pelo CPF ou pelo nome)? O atendimento já está no sistema?
create or replace function public.importar_conferir(_linhas jsonb)
returns jsonb
language plpgsql stable security invoker set search_path to 'public' as $$
begin
  if not public.eh_escritorio() then raise exception 'Importar: só o escritório importa planilhas.' using errcode = 'insufficient_privilege'; end if;
  if jsonb_typeof(_linhas) is distinct from 'array' then raise exception 'Importar: a planilha está vazia.'; end if;
  if jsonb_array_length(_linhas) > 1000 then raise exception 'Importar: envie até 1.000 linhas por vez.'; end if;
  return (
    with l as materialized (select x.n, public.cpf_digitos(x.cpf) as doc, regexp_replace(btrim(public.texto_busca(x.nome)), '\s+', ' ', 'g') as chave, x.servico, x.dia from jsonb_to_recordset(_linhas) x(n int, cpf text, nome text, servico uuid, dia date)),
    p as materialized (select r.id, btrim(r.name) as nome, regexp_replace(btrim(public.texto_busca(r.name)), '\s+', ' ', 'g') as chave, public.cpf_digitos(c.cpf) as doc from public.producers r left join public.admin_producer_cpfs() c on c.id = r.id),
    nomes as materialized (select chave, min(id::text)::uuid as id, min(nome) as nome, count(*) as n from p where chave <> '' group by chave),
    a as (select l.*, coalesce(d.id, case when m.n = 1 then m.id end) as pessoa, case when d.id is not null then d.nome when m.n = 1 then m.nome end as cadastro,
             case when d.id is not null then 'cpf' when m.n = 1 then 'nome' when m.n > 1 then 'varios' end as por
            from l left join p d on l.doc <> '' and d.doc = l.doc left join nomes m on m.chave = l.chave)
    select coalesce(jsonb_agg(jsonb_build_object('n', a.n, 'id', a.pessoa, 'nome', a.cadastro, 'por', a.por,
        'ja', (select count(*) from public.services s where s.producer_id = a.pessoa and s.demand_type_id = a.servico and s.scheduled_date = a.dia and s.status <> 'cancelled')) order by a.n), '[]'::jsonb) from a);
end $$;

-- 2. Grava tudo ou nada. `_envio` vem do aparelho: mandar de novo não repete.
-- Linha com `produtor` usa esse cadastro; sem ele, procura pelo CPF e só então cria.
-- Se alguma já existe e não veio com `mesmo_assim`, não grava nada e devolve quais são.
create or replace function public.importar_atendimentos(_envio uuid, _linhas jsonb)
returns jsonb
language plpgsql security invoker set search_path to 'public' as $$
declare total integer; ja integer; ruim integer; novos integer; repetidas jsonb;
begin
  if not public.eh_escritorio() then raise exception 'Importar: só o escritório importa planilhas.' using errcode = 'insufficient_privilege'; end if;
  if _envio is null or jsonb_typeof(_linhas) is distinct from 'array' or jsonb_array_length(_linhas) = 0 then raise exception 'Importar: nenhuma linha para importar.'; end if;
  total := jsonb_array_length(_linhas);
  if total > 1000 then raise exception 'Importar: envie até 1.000 linhas por vez.'; end if;
  -- Uma importação por vez: a segunda espera e enxerga a primeira.
  perform pg_advisory_xact_lock(hashtext('importar_atendimentos'));

  select count(*) into ja from public.services s where s.id in (select md5(_envio::text || ':' || x.n)::uuid from jsonb_to_recordset(_linhas) x(n int));
  if ja > 0 then return jsonb_build_object('total', ja, 'novos', 0, 'repetidas', '[]'::jsonb, 'ja_enviado', true); end if;

  if (select count(distinct x.n) from jsonb_to_recordset(_linhas) x(n int)) <> total then raise exception 'Importar: há linhas com o mesmo número. Envie o arquivo de novo.'; end if;
  select min(x.n) into ruim from jsonb_to_recordset(_linhas) x(n int, servico uuid, dia date, situacao text, finalizado date, cadastro date)
   where x.servico is null or x.dia is null or x.situacao is null or x.situacao not in ('pending', 'in_progress', 'completed', 'proximo')
      or x.dia not between date '2000-01-01' and current_date + 1100 or x.finalizado not between date '2000-01-01' and current_date + 1 or x.cadastro not between date '2000-01-01' and current_date + 1;
  if ruim is not null then raise exception 'Importar: confira o serviço, a situação e as datas da linha %.', ruim; end if;
  select min(x.n) into ruim from jsonb_to_recordset(_linhas) x(n int, produtor uuid) where x.produtor is not null and not exists (select 1 from public.producers p where p.id = x.produtor);
  if ruim is not null then raise exception 'Importar: o produtor da linha % não está mais no cadastro. Confira de novo.', ruim; end if;
  select min(x.n) into ruim from jsonb_to_recordset(_linhas) x(n int, produtor uuid, nome text, cpf text) where x.produtor is null and (length(public.cpf_digitos(x.cpf)) not in (11, 14) or btrim(coalesce(x.nome, '')) = '');
  if ruim is not null then raise exception 'Importar: falta o nome ou o CPF do produtor da linha %.', ruim; end if;

  select jsonb_agg(r.n order by r.n) into repetidas from (
    select l.n, l.mesmo_assim, l.pessoa, l.servico, l.dia, row_number() over (partition by l.quem, l.servico, l.dia order by l.n) as vez
      from (select x.n, x.servico, x.dia, coalesce(x.mesmo_assim, false) as mesmo_assim, coalesce(x.produtor, c.id) as pessoa, coalesce(x.produtor::text, c.id::text, public.cpf_digitos(x.cpf)) as quem
              from jsonb_to_recordset(_linhas) x(n int, produtor uuid, cpf text, servico uuid, dia date, mesmo_assim boolean)
              left join public.admin_producer_cpfs() c on x.produtor is null and public.cpf_digitos(c.cpf) = public.cpf_digitos(x.cpf)) l) r
   where not r.mesmo_assim and (r.vez > 1 or exists (select 1 from public.services s where s.producer_id = r.pessoa and s.demand_type_id = r.servico and s.scheduled_date = r.dia and s.status <> 'cancelled'));
  if repetidas is not null then return jsonb_build_object('total', 0, 'novos', 0, 'repetidas', repetidas, 'ja_enviado', false); end if;

  insert into public.producers (name, cpf, phone)
  select distinct on (public.cpf_digitos(x.cpf)) btrim(x.nome), public.cpf_digitos(x.cpf), nullif(btrim(x.telefone), '')
    from jsonb_to_recordset(_linhas) x(n int, produtor uuid, nome text, cpf text, telefone text)
   where x.produtor is null and not exists (select 1 from public.admin_producer_cpfs() c where public.cpf_digitos(c.cpf) = public.cpf_digitos(x.cpf))
   order by public.cpf_digitos(x.cpf), x.n;
  get diagnostics novos = row_count;

  insert into public.locations (name, settlement_id)
  select distinct on (x.assentamento, public.texto_busca(btrim(x.localidade))) btrim(x.localidade), x.assentamento
    from jsonb_to_recordset(_linhas) x(n int, assentamento uuid, localidade text)
   where x.assentamento is not null and btrim(coalesce(x.localidade, '')) <> ''
     and not exists (select 1 from public.locations o where o.settlement_id = x.assentamento and public.texto_busca(btrim(o.name)) = public.texto_busca(btrim(x.localidade)))
   order by x.assentamento, public.texto_busca(btrim(x.localidade)), x.n;

  insert into public.services (id, producer_id, demand_type_id, settlement_id, location_id, scheduled_date, status, priority, worked_area, limestone_quantity, input_quantity,
      machinery_id, operator_id, responsible_technician_id, dam_issued, dam_paid, notes, created_by, created_at, completed_at, appointment_date)
  select md5(_envio::text || ':' || x.n)::uuid, coalesce(x.produtor, c.id), x.servico, x.assentamento,
      (select o.id from public.locations o where o.settlement_id = x.assentamento and btrim(coalesce(x.localidade, '')) <> '' and public.texto_busca(btrim(o.name)) = public.texto_busca(btrim(x.localidade)) order by o.id limit 1),
      x.dia, x.situacao, coalesce(x.prioridade, 'medium'), x.area, x.calcario, x.insumos, x.maquina, x.operador, x.tecnico, coalesce(x.dam_emitida, false), coalesce(x.dam_paga, false), nullif(btrim(x.nota), ''), auth.uid(),
      -- Meio-dia daqui: o dia é o mesmo em qualquer fuso.
      coalesce((x.cadastro + time '12:00') at time zone 'America/Cuiaba', now()),
      case when x.situacao = 'completed' then (x.finalizado + time '12:00') at time zone 'America/Cuiaba' end, case when x.situacao = 'completed' then x.finalizado end
    from jsonb_to_recordset(_linhas) x(n int, produtor uuid, cpf text, servico uuid, assentamento uuid, localidade text, dia date, situacao text, prioridade text, area numeric, calcario numeric, insumos numeric,
      maquina uuid, operador uuid, tecnico uuid, dam_emitida boolean, dam_paga boolean, nota text, cadastro date, finalizado date)
    left join public.admin_producer_cpfs() c on x.produtor is null and public.cpf_digitos(c.cpf) = public.cpf_digitos(x.cpf)
   order by x.n;
  return jsonb_build_object('total', total, 'novos', novos, 'repetidas', '[]'::jsonb, 'ja_enviado', false);
end $$;

revoke all on function public.importar_conferir(jsonb), public.importar_atendimentos(uuid, jsonb) from public, anon;
grant execute on function public.importar_conferir(jsonb), public.importar_atendimentos(uuid, jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';
