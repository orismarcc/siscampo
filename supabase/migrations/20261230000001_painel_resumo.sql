-- Resumo do Painel em uma consulta: finalizados por mês, o que pede atenção, quem está no
-- campo e onde esperam a máquina. Só soma o que a pessoa já pode ver (as regras do banco valem).
create or replace function public.painel_resumo(_ano integer default null, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with hoje as materialized (select (now() at time zone _fuso)::date as dia),
ativos as materialized (select distinct user_id from public.user_roles where is_active),
operadores as materialized (select distinct user_id from public.user_roles where is_active and role = 'operator'),
base as materialized (
  select s.id, s.status, s.settlement_id, s.demand_type_id, s.operator_id, s.appointment_date, s.dam_paid, s.dam_paid_at,
         s.position, s.scheduled_date, s.started_at, d.category as categoria,
         coalesce(s.operator_id in (select user_id from ativos), false) as operador_ativo,
         case when s.status = 'completed' then (s.completed_at at time zone _fuso)::date end as fim
    from public.services s
    left join public.demand_types d on d.id = s.demand_type_id
   where s.status <> 'cancelled' and d.category is distinct from 'entregas'
),
ano as (select coalesce(_ano, extract(year from dia)::int) as n from hoje),
por_mes as (
  select extract(month from b.fim)::int as mes, count(*)::int as q
    from base b, ano where b.fim >= make_date(ano.n, 1, 1) and b.fim < make_date(ano.n + 1, 1, 1) group by 1
),
abertos as materialized (select * from base where status in ('pending', 'proximo', 'in_progress')),
visitas as (
  select a.* from abertos a, hoje where a.categoria = 'assistencia_tecnica' and a.appointment_date < hoje.dia
),
-- Mesma regra do grupo "Pagaram e esperam" de Atendimentos: pago e fora da fila de um operador ativo.
espera as materialized (
  select * from abertos where coalesce(dam_paid, false) and not (status in ('proximo', 'in_progress') and operador_ativo)
),
-- Quem atende o lugar E faz algum dos serviços que esperam lá (cadastro sem tipos = faz todos).
atendem as (
  select distinct e.settlement_id, p.name
    from espera e
    join public.operator_settlements os on os.settlement_id = e.settlement_id
    join operadores o on o.user_id = os.operator_id
    join public.profiles p on p.id = os.operator_id
   where e.categoria is distinct from 'assistencia_tecnica' and e.categoria is distinct from 'implementos_equipamentos'
     and (not exists (select 1 from public.operator_demand_types t where t.operator_id = os.operator_id)
       or exists (select 1 from public.operator_demand_types t where t.operator_id = os.operator_id and t.demand_type_id = e.demand_type_id))
),
lugares as (
  select e.settlement_id, l.name as nome, count(*)::int as total, max(hoje.dia - e.dam_paid_at) as maior
    from espera e cross join hoje left join public.settlements l on l.id = e.settlement_id group by 1, 2
)
select jsonb_build_object(
  'ano', (select n from ano),
  'anos', coalesce((select jsonb_agg(a order by a desc) from (select distinct extract(year from fim)::int a from base where fim is not null) x), '[]'),
  'meses', (select jsonb_agg(coalesce(p.q, 0) order by m) from generate_series(1, 12) m left join por_mes p on p.mes = m),
  'visitas', (select jsonb_build_object('total', count(*), 'mais_antiga', min(appointment_date)) from visitas),
  'espera', (select jsonb_build_object('total', count(*), 'maior', max(hoje.dia - e.dam_paid_at), 'sem_quem_atenda', count(*) filter (where not e.operador_ativo)) from espera e, hoje),
  'lugares', coalesce((select jsonb_agg(jsonb_build_object('id', l.settlement_id, 'nome', l.nome, 'total', l.total, 'maior', l.maior,
                'operadores', coalesce((select jsonb_agg(a.name order by a.name) from atendem a where a.settlement_id = l.settlement_id), '[]'))
              order by l.total desc, l.maior desc nulls last, l.nome) from lugares l), '[]'),
  -- Em execução e próximos, na ordem da fila. Próximo de operador desativado não está na fila de ninguém.
  'campo', coalesce((select jsonb_agg(c.id order by (c.status = 'proximo')::int, c.started_at desc nulls last, c.appointment_date nulls last, c.position nulls last, c.scheduled_date, c.id)
              from abertos c where c.status = 'in_progress' or (c.status = 'proximo' and (c.operator_id is null or c.operador_ativo))), '[]'),
  'manutencoes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'maquina', q.name, 'descricao', m.description, 'desde', m.started_at) order by m.started_at)
              from public.machinery_maintenance m left join public.machinery q on q.id = m.machinery_id where m.ended_at is null), '[]')
)
$$;
revoke all on function public.painel_resumo(integer, text) from public, anon;
grant execute on function public.painel_resumo(integer, text) to authenticated, service_role;
