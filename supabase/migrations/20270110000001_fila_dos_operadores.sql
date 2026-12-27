-- Atendimentos por operador: quem está pronto para ir a campo, na fila de quem, e a passagem de um operador para outro.
-- As consultas rodam com a permissão de quem chama.

-- 1. A tela inteira: os prontos (pagos, próximos ou em execução) e os operadores.
--    O Assistente de Campo recebe só o que o cadastro dele libera (serviço, máquina, assentamento e gleba).
create or replace function public.fila_dos_operadores(_fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with eu as materialized (
  select (select public.has_role(auth.uid(), 'admin')) as equipe, (select public.eh_escritorio()) as escritorio, extract(year from now() at time zone _fuso)::int as ano
),
so_tipos as materialized (select x.demand_type_id as id from public.operator_demand_types x, eu where x.operator_id = auth.uid() and not eu.escritorio),
so_maquinas as materialized (select x.machinery_id as id from public.operator_machinery x, eu where x.operator_id = auth.uid() and not eu.escritorio),
so_lugares as materialized (select x.settlement_id as id from public.operator_settlements x, eu where x.operator_id = auth.uid() and not eu.escritorio),
so_glebas as materialized (select g.id, g.settlement_id from public.operator_glebas x join public.glebas g on g.id = x.gleba_id, eu where x.operator_id = auth.uid() and not eu.escritorio),
v as materialized (
  select s.id, s.operator_id, s.status, s.position, s.producer_id, s.demand_type_id, s.settlement_id, s.scheduled_date, s.completed_at, s.latitude, s.longitude,
         p.name as produtor, coalesce(s.dam_paid, false) as por_dam, public.pagou(s.dam_paid, s.posto_pago_em, s.posto_revisao_em, s.posto_sem_data) as pagou, s.dam_paid_at, s.posto_pago_em
    from public.services s cross join eu left join public.producers p on p.id = s.producer_id
   where eu.equipe
     and (s.status in ('pending', 'proximo', 'in_progress') or (s.status = 'completed' and s.completed_at >= make_timestamptz(eu.ano, 1, 1, 0, 0, 0, _fuso)))
     and (not exists (select 1 from so_tipos) or s.demand_type_id in (select id from so_tipos))
     and (not exists (select 1 from so_maquinas) or s.machinery_id in (select id from so_maquinas))
     and (not exists (select 1 from so_lugares) or s.settlement_id in (select id from so_lugares))
     and (not exists (select 1 from so_glebas g where g.settlement_id = s.settlement_id) or p.gleba_id in (select id from so_glebas))
),
prontos as materialized (
  select v.*, t.name as tipo, t.category as grupo, t.operation_type as maquina, t.foto_path as foto, a.name as lugar
    from v left join public.demand_types t on t.id = v.demand_type_id left join public.settlements a on a.id = v.settlement_id
   where v.status in ('proximo', 'in_progress') or (v.status = 'pending' and v.pagou)
),
-- Sem operador só conta nos serviços que usam operador.
na_tela as materialized (
  select * from prontos where operator_id is not null or coalesce(grupo, '') not in ('assistencia_tecnica', 'implementos_equipamentos', 'entregas')
),
papeis as materialized (select user_id, bool_or(is_active) as ativo, bool_or(is_active and role = 'operator') as recebe, bool_or(role = 'operator') as operador from public.user_roles group by 1),
feitos as (select operator_id, count(*)::int as n, max((completed_at at time zone _fuso)::date) as ultimo from v where status = 'completed' and operator_id is not null group by 1),
gente as (
  select r.user_id as id from papeis r, eu where r.operador and eu.escritorio
  union select operator_id from na_tela where operator_id is not null
  union select operator_id from feitos
)
select jsonb_build_object(
  'ano', (select ano from eu),
  'operadores', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', coalesce(nullif(btrim(p.name), ''), 'Operador'), 'ativo', coalesce(r.ativo, false), 'recebe', coalesce(r.recebe, false),
      'feitos', coalesce(f.n, 0), 'ultimo', f.ultimo,
      'tipos', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.name, 'grupo', t.category, 'maquina', t.operation_type, 'foto', t.foto_path) order by t.name) from public.operator_demand_types x join public.demand_types t on t.id = x.demand_type_id where x.operator_id = g.id), '[]'::jsonb),
      'lugares', coalesce((select jsonb_agg(x.settlement_id) from public.operator_settlements x where x.operator_id = g.id), '[]'::jsonb)) order by p.name, g.id)
    from gente g left join papeis r on r.user_id = g.id left join public.profiles p on p.id = g.id left join feitos f on f.operator_id = g.id), '[]'::jsonb),
  -- Em execução, depois os próximos na ordem da fila, depois quem pagou há mais tempo.
  'itens', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'operador', operator_id, 'situacao', status, 'produtor', coalesce(produtor, 'Sem nome'), 'tipo_id', demand_type_id, 'tipo', tipo, 'grupo', grupo, 'maquina', maquina, 'foto', foto,
      'lugar_id', settlement_id, 'lugar', lugar, 'pedido', scheduled_date, 'pago', case when por_dam then 'dam' when pagou then 'posto' end, 'pago_em', (case when por_dam then dam_paid_at::date when pagou then posto_pago_em::date end),
      'lat', latitude, 'lng', longitude)
      order by case status when 'in_progress' then 0 when 'proximo' then 1 else 2 end, case when status = 'proximo' then position end nulls last,
               (case when por_dam then dam_paid_at::date when pagou then posto_pago_em::date end) nulls last, scheduled_date nulls last, id) from na_tela), '[]'::jsonb)
)
$$;

-- 2. Passa um ou vários atendimentos sem operador ativo para alguém: ou todos, ou nenhum. Devolve como estavam, para desfazer.
create or replace function public.passar_atendimentos(_ids uuid[], _para uuid)
returns jsonb
language plpgsql security invoker set search_path to 'public' as $$
declare
  ids uuid[]; antes jsonb; maquina uuid; achados int; n int; nome text;
begin
  if not public.eh_escritorio() then raise exception 'Atendimento: só o escritório passa atendimentos.' using errcode = 'insufficient_privilege'; end if;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(_ids) x where x is not null;
  if cardinality(ids) = 0 then raise exception 'Atendimento: marque pelo menos um.'; end if;
  if not exists (select 1 from public.user_roles where user_id = _para and role = 'operator' and is_active) then raise exception 'Atendimento: este operador não está ativo.'; end if;

  -- Duas pessoas ao mesmo tempo: a segunda espera e encontra o atendimento já passado.
  perform 1 from public.services where id = any(ids) order by id for update;
  select count(*), jsonb_agg(jsonb_build_object('id', id, 'operador', operator_id, 'maquina', machinery_id, 'situacao', status)) into achados, antes from public.services where id = any(ids);
  if achados <> cardinality(ids) then raise exception 'Atendimento: um deles não existe mais. Confira a lista e tente de novo.'; end if;
  if exists (select 1 from public.services where id = any(ids) and (status is null or status not in ('pending', 'proximo', 'in_progress'))) then raise exception 'Atendimento: um deles já foi finalizado ou cancelado. Confira a lista e tente de novo.'; end if;
  if exists (select 1 from public.services s join public.user_roles r on r.user_id = s.operator_id and r.is_active where s.id = any(ids)) then raise exception 'Atendimento: um deles já está com um operador ativo. Confira a lista e tente de novo.'; end if;
  -- Cadastro sem serviços = faz todos (mesma regra do celular do operador).
  if exists (select 1 from public.operator_demand_types where operator_id = _para) then
    select t.name into nome from public.services s left join public.demand_types t on t.id = s.demand_type_id
     where s.id = any(ids) and not exists (select 1 from public.operator_demand_types d where d.operator_id = _para and d.demand_type_id = s.demand_type_id) limit 1;
    if found then raise exception 'Atendimento: este operador não faz %.', coalesce(nome, 'este serviço'); end if;
  end if;

  -- Com uma máquina só no cadastro, ela vai junto; com várias ou nenhuma, fica a que estava.
  select min(m.id::text)::uuid into maquina from public.operator_machinery x join public.machinery m on m.id = x.machinery_id
   where x.operator_id = _para having count(*) = 1 and bool_and(m.is_active);
  update public.services set operator_id = _para, machinery_id = coalesce(maquina, machinery_id) where id = any(ids);
  get diagnostics n = row_count;
  if n <> cardinality(ids) then raise exception 'new row violates row-level security policy' using errcode = '42501'; end if;
  return antes;
end $$;

-- 3. Desfaz a passagem. O que foi iniciado depois dela, finalizado ou passado para outra pessoa fica como está. Devolve quantos voltaram.
create or replace function public.desfazer_passagem(_antes jsonb, _de uuid)
returns integer
language plpgsql security invoker set search_path to 'public' as $$
declare n int;
begin
  if not public.eh_escritorio() then raise exception 'Atendimento: só o escritório passa atendimentos.' using errcode = 'insufficient_privilege'; end if;
  if jsonb_typeof(_antes) is distinct from 'array' then raise exception 'Atendimento: nada para desfazer.'; end if;
  update public.services s set operator_id = nullif(a->>'operador', '')::uuid, machinery_id = nullif(a->>'maquina', '')::uuid
    from jsonb_array_elements(_antes) a
   where s.id = (a->>'id')::uuid and s.operator_id = _de and (s.status::text in ('pending', 'proximo') or s.status::text = a->>'situacao');
  get diagnostics n = row_count;
  return n;
end $$;

do $$ declare f text; begin
  foreach f in array array['fila_dos_operadores(text)', 'passar_atendimentos(uuid[],uuid)', 'desfazer_passagem(jsonb,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
