-- Patrimônio em estante: os bens de mesmo nome num cartão só, a mudança de lugar de uma vez e o desfazer.
-- As consultas rodam com a permissão de quem chama.

-- 1. Os bens que passam pelos filtros. Os que tiveram baixa só aparecem quando pedidos.
create or replace function public.patrimonio_filtrado(_filtros jsonb default '{}')
returns setof public.patrimony
language sql stable security invoker set search_path to 'public' as $$
  select b.* from public.patrimony b
   cross join (select coalesce(_filtros->>'situacao', '') as situacao, public.texto_busca(btrim(_filtros->>'busca')) as busca) f
   where coalesce(b.written_off, false) = (f.situacao = 'baixa')
     and (f.busca = '' or strpos(public.texto_busca(concat_ws(' | ', b.name, b.patrimony_number, b.patrimony_number_state, b.category, b.location, b.responsible_name, b.chassis)), f.busca) > 0)
     and (coalesce(_filtros->>'tipo', '') = '' or coalesce(b.category, 'Sem tipo') = _filtros->>'tipo')
     and (coalesce(_filtros->>'ano', '') = '' or extract(year from b.acquisition_date)::int::text = _filtros->>'ano')
     and (coalesce(_filtros->>'nome', '') = '' or public.texto_busca(btrim(b.name)) = public.texto_busca(btrim(_filtros->>'nome')))
     and case f.situacao
           when 'sem_lugar' then nullif(btrim(b.location), '') is null
           when 'sem_responsavel' then nullif(btrim(b.responsible_name), '') is null
           when 'sem_estado' then b.condition is null
           when 'sem_foto' then coalesce(b.image_url, b.image_url_2, b.image_url_3) is null
           when 'sem_valor' then b.value is null
           when 'atencao' then b.condition in ('ruim', 'pessimo')
           when 'otimo' then b.condition = 'otimo' when 'bom' then b.condition = 'bom'
           when 'ruim' then b.condition = 'ruim' when 'pessimo' then b.condition = 'pessimo'
           else true end
$$;

-- 2. A tela: o valor por tipo (sem os que tiveram baixa) e os cartões, um por nome e tipo.
create or replace function public.patrimonio_estante(_filtros jsonb default '{}', _limite integer default 24)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with todos as materialized (select coalesce(category, 'Sem tipo') as tipo, value, current_value, coalesce(written_off, false) as written_off, acquisition_date from public.patrimony),
vale as (select * from todos where not written_off),
-- As abas contam com os outros filtros ligados; os cartões, também com o tipo.
f as materialized (select * from public.patrimonio_filtrado(_filtros - 'tipo')),
cartoes as materialized (
  select public.texto_busca(btrim(name)) as chave, coalesce(category, 'Sem tipo') as tipo, count(*)::int as n, min(btrim(name)) as nome, min(value) as menor, max(value) as maior, count(*) filter (where value is null)::int as sem_valor,
         count(*) filter (where nullif(btrim(location), '') is null)::int as sem_lugar, count(*) filter (where condition in ('ruim', 'pessimo'))::int as atencao,
         (array_agg(coalesce(image_url, image_url_2, image_url_3) order by patrimony_number) filter (where coalesce(image_url, image_url_2, image_url_3) is not null))[1] as foto,
         (array_agg(id order by patrimony_number, id))[1] as id, min(patrimony_number) as num
    from f where coalesce(_filtros->>'tipo', '') = '' or coalesce(category, 'Sem tipo') = _filtros->>'tipo' group by 1, 2
),
parte as (select * from cartoes order by (foto is null), chave, tipo limit least(greatest(coalesce(_limite, 24), 1), 1000))
select jsonb_build_object(
  'resumo', (select jsonb_build_object('n', count(*), 'valor', coalesce(sum(value), 0), 'sem_valor', count(*) filter (where value is null), 'atual', coalesce(sum(current_value), 0), 'com_atual', count(current_value),
      'baixados', (select count(*) from todos where written_off)) from vale),
  'tipos', coalesce((select jsonb_agg(jsonb_build_object('nome', tipo, 'n', n, 'valor', valor) order by valor desc, tipo) from (select tipo, count(*) as n, coalesce(sum(value), 0) as valor from vale group by 1) t), '[]'::jsonb),
  'anos', coalesce((select jsonb_agg(ano order by ano desc) from (select distinct extract(year from acquisition_date)::int as ano from todos where acquisition_date is not null) a), '[]'::jsonb),
  'abas', coalesce((select jsonb_object_agg(tipo, n) from (select coalesce(category, 'Sem tipo') as tipo, count(*) as n from f group by 1) t), '{}'::jsonb),
  'bens', (select coalesce(sum(n), 0) from cartoes), 'total', (select count(*) from cartoes),
  'cartoes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'tipo', tipo, 'n', n, 'num', num, 'menor', menor, 'maior', maior, 'sem_valor', sem_valor, 'sem_lugar', sem_lugar, 'atencao', atencao, 'foto', foto)
      order by (foto is null), chave, tipo) from parte), '[]'::jsonb)
)
$$;

-- 3. Por dentro de um cartão: cada bem, os sem lugar primeiro.
create or replace function public.patrimonio_unidades(_filtros jsonb, _limite integer default 50)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with u as materialized (select id, patrimony_number, nullif(btrim(location), '') as location, value, condition from public.patrimonio_filtrado(_filtros)),
parte as (select * from u order by (location is not null), patrimony_number, id limit least(greatest(coalesce(_limite, 50), 1), 1000))
select jsonb_build_object('total', (select count(*) from u), 'valor', (select coalesce(sum(value), 0) from u),
  'itens', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'num', patrimony_number, 'lugar', location, 'valor', value, 'estado', condition) order by (location is not null), patrimony_number, id) from parte), '[]'::jsonb))
$$;

-- 4. Lugares e pessoas já usados, para tocar em vez de digitar.
create or replace function public.patrimonio_sugestoes()
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
  select jsonb_build_object(
    'lugares', coalesce((select jsonb_agg(nome order by n desc, nome) from (select min(btrim(location)) as nome, count(*) as n from public.patrimony where written_off is not true and nullif(btrim(location), '') is not null group by public.texto_busca(btrim(location)) order by 2 desc, 1 limit 30) l), '[]'::jsonb),
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('nome', nome, 'telefone', telefone) order by n desc, nome) from (select min(btrim(responsible_name)) as nome, (array_agg(responsible_phone order by updated_at desc) filter (where nullif(btrim(responsible_phone), '') is not null))[1] as telefone, count(*) as n
        from public.patrimony where written_off is not true and nullif(btrim(responsible_name), '') is not null group by public.texto_busca(btrim(responsible_name)) order by 3 desc, 1 limit 30) p), '[]'::jsonb))
$$;

-- 5. Muda o bem de lugar: o histórico e o bem juntos, ou nada. `_mudanca` vem do aparelho: enviar de novo não repete.
create or replace function public.mudar_bem_de_lugar(_mudanca uuid, _bem uuid, _dia date, _lugar text, _responsavel text, _telefone text, _estado text, _nota text default null)
returns jsonb
language plpgsql security invoker set search_path to 'public' as $$
declare
  b public.patrimony; antes jsonb; ultima date;
  lugar text := nullif(btrim(_lugar), ''); pessoa text := nullif(btrim(_responsavel), ''); fone text := nullif(btrim(_telefone), ''); estado text := nullif(_estado, ''); nota text := nullif(btrim(_nota), '');
begin
  if not public.eh_escritorio() then raise exception 'Patrimônio: só o escritório muda um bem de lugar.' using errcode = 'insufficient_privilege'; end if;
  if _mudanca is null or _dia is null then raise exception 'Patrimônio: informe a data da mudança.'; end if;
  -- Duas pessoas ao mesmo tempo: a segunda espera a primeira terminar.
  select * into b from public.patrimony where id = _bem for update;
  if not found then raise exception 'Patrimônio: este bem não existe mais. A lista foi atualizada.'; end if;
  if exists (select 1 from public.patrimony_transfers where id = _mudanca and patrimony_id = _bem) then return null; end if;
  if b.written_off then raise exception 'Patrimônio: este bem teve baixa. Desfaça a baixa antes de mudar de lugar.'; end if;
  if lugar is null and pessoa is null and estado is null then raise exception 'Patrimônio: informe o lugar, o responsável ou o estado.'; end if;
  if (lugar, pessoa, fone, estado) is not distinct from (nullif(btrim(b.location), ''), nullif(btrim(b.responsible_name), ''), nullif(btrim(b.responsible_phone), ''), b.condition) and nota is null then raise exception 'Patrimônio: nada mudou neste bem.'; end if;
  -- Um dia de folga para o aparelho em outro fuso.
  if _dia > (now() at time zone 'America/Cuiaba')::date + 1 then raise exception 'Patrimônio: a data da mudança ainda não chegou.'; end if;
  select max(transferred_at) into ultima from public.patrimony_transfers where patrimony_id = _bem and transferred_at <= (now() at time zone 'America/Cuiaba')::date + 1;
  if _dia < ultima then raise exception 'Patrimônio: este bem já tem uma mudança em %. Use essa data ou uma depois.', to_char(ultima, 'DD/MM/YYYY'); end if;

  antes := jsonb_build_object('lugar', b.location, 'responsavel', b.responsible_name, 'telefone', b.responsible_phone, 'estado', b.condition);
  insert into public.patrimony_transfers (id, patrimony_id, transferred_at, location, responsible_name, responsible_phone, condition, notes, created_by)
  values (_mudanca, _bem, _dia, lugar, pessoa, fone, estado, nota, auth.uid());
  update public.patrimony set location = lugar, responsible_name = pessoa, responsible_phone = fone, condition = estado where id = _bem;
  if not found then raise exception 'new row violates row-level security policy' using errcode = '42501'; end if;
  return antes;
end $$;

-- 6. Desfaz a própria mudança, logo depois, se ninguém mexeu no bem desde então. Devolve se desfez.
create or replace function public.desfazer_mudanca_do_bem(_mudanca uuid, _antes jsonb)
returns boolean
language plpgsql security invoker set search_path to 'public' as $$
declare t public.patrimony_transfers; b public.patrimony;
begin
  if not public.eh_escritorio() then raise exception 'Patrimônio: só o escritório muda um bem de lugar.' using errcode = 'insufficient_privilege'; end if;
  if jsonb_typeof(_antes) is distinct from 'object' then raise exception 'Patrimônio: nada para desfazer.'; end if;
  select p.* into b from public.patrimony p join public.patrimony_transfers x on x.patrimony_id = p.id where x.id = _mudanca for update of p;
  if not found then return false; end if;
  -- Relê depois da espera: outra pessoa pode ter mudado o bem nesse meio tempo.
  select * into b from public.patrimony where id = b.id;
  select * into t from public.patrimony_transfers where id = _mudanca;
  if t.id is null or t.created_by is distinct from auth.uid() or t.created_at < now() - interval '10 minutes'
     or exists (select 1 from public.patrimony_transfers x where x.patrimony_id = t.patrimony_id and x.id <> t.id and x.created_at > t.created_at)
     or (b.location, b.responsible_name, b.responsible_phone, b.condition) is distinct from (t.location, t.responsible_name, t.responsible_phone, t.condition) then return false; end if;
  update public.patrimony set location = _antes->>'lugar', responsible_name = _antes->>'responsavel', responsible_phone = _antes->>'telefone', condition = _antes->>'estado' where id = t.patrimony_id;
  delete from public.patrimony_transfers where id = t.id;
  return found;
end $$;

do $$ declare f text; begin
  foreach f in array array['patrimonio_filtrado(jsonb)', 'patrimonio_estante(jsonb,integer)', 'patrimonio_unidades(jsonb,integer)', 'patrimonio_sugestoes()', 'mudar_bem_de_lugar(uuid,uuid,date,text,text,text,text,text)', 'desfazer_mudanca_do_bem(uuid,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
