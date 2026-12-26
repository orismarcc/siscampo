-- Tela Análises: os finalizados do ano e do ano anterior, resumidos em uma consulta só.
-- Sem nome de produtor: cada um vira um número, que serve só para contar quantos foram atendidos.
create or replace function public.analises(_ano integer default null, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with pode as materialized (select coalesce(public.has_role(auth.uid(), 'admin'), false) as sim),
feitos as materialized (
  select x.*, extract(year from x.em)::int as ano, extract(month from x.em)::int as mes, extract(day from x.em)::int as dia,
         dense_rank() over (order by x.producer_id) as produtor
    from (select s.id, s.completed_at at time zone _fuso as em, s.producer_id, s.settlement_id as lugar, s.demand_type_id as tipo,
                 s.operator_id, case when s.operator_id is null then s.responsible_technician_id end as tecnico_id,
                 s.worked_hours as h, s.worked_area as ha, s.fuel_liters as l,
                 case d.category when 'calcario' then s.limestone_quantity when 'logistica_insumos' then s.input_quantity end as t
            from public.services s join public.demand_types d on d.id = s.demand_type_id
           where s.status = 'completed' and s.completed_at is not null and d.category is distinct from 'entregas') x
   where (select sim from pode) and (_ano is null or (x.em >= make_date(_ano - 1, 1, 1) and x.em < make_date(_ano + 1, 1, 1)))
),
-- Uma linha por item entregue. Entrega sem itens usa a quantidade dela mesma.
entregues as materialized (
  select y.*, extract(year from y.em)::int as ano, extract(month from y.em)::int as mes, extract(day from y.em)::int as dia,
         dense_rank() over (order by y.producer_id) as produtor, dense_rank() over (order by y.id) as entrega
    from (select e.id, e.producer_id, e.settlement_id as lugar, coalesce(l.demand_type_id, e.demand_type_id) as tipo,
                 case when i.id is null then e.quantity else i.quantity end as q,
                 coalesce(e.completed_at at time zone _fuso, e.delivery_date_end::timestamp, e.delivery_date_start::timestamp, e.created_at at time zone _fuso) as em
            from public.deliveries e
            left join public.delivery_items i on i.delivery_id = e.id
            left join public.delivery_lots l on l.id = i.lot_id
           where e.status = 'completed') y
   where (select sim from pode) and (_ano is null or (y.em >= make_date(_ano - 1, 1, 1) and y.em < make_date(_ano + 1, 1, 1)))
),
lugares as materialized (
  select u.lugar as id, s.name as nome, row_number() over (order by s.name, u.lugar) - 1 as i
    from (select lugar from feitos union select lugar from entregues) u left join public.settlements s on s.id = u.lugar where u.lugar is not null
),
tipos as materialized (
  select d.id, d.name as nome, d.category as categoria, d.operation_type as op, row_number() over (order by d.name, d.id) - 1 as i
    from public.demand_types d where d.id in (select tipo from feitos union select tipo from entregues)
),
quem as materialized (
  select q.*, row_number() over (order by q.nome, q.id) - 1 as i
    from (select p.id, p.name as nome, false as tecnico from public.profiles p where p.id in (select operator_id from feitos)
          union all
          select r.id, r.name, true from public.responsible_technicians r where r.id in (select tecnico_id from feitos)) q
)
select jsonb_build_object(
  'ano', _ano,
  'anos', coalesce((select jsonb_agg(a order by a desc) from (
      select distinct extract(year from s.completed_at at time zone _fuso)::int as a from public.services s where s.status = 'completed' and s.completed_at is not null and (select sim from pode)
      union select extract(year from e.completed_at at time zone _fuso)::int from public.deliveries e where e.status = 'completed' and e.completed_at is not null and (select sim from pode)) x), '[]'),
  'lugares', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome) order by i) from lugares), '[]'),
  'tipos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'categoria', categoria, 'op', op) order by i) from tipos), '[]'),
  'quem', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'tecnico', tecnico) order by i) from quem), '[]'),
  -- [ano, mês, dia, lugar, tipo, quem fez, produtor, horas, hectares, litros, toneladas]
  'servicos', coalesce((select jsonb_agg(jsonb_build_array(f.ano, f.mes, f.dia, g.i, t.i, q.i, f.produtor, f.h, f.ha, f.l, f.t) order by f.em, f.id)
      from feitos f left join lugares g on g.id = f.lugar left join tipos t on t.id = f.tipo
      left join quem q on (q.id = f.operator_id and not q.tecnico) or (q.id = f.tecnico_id and q.tecnico)), '[]'),
  -- [ano, mês, dia, lugar, produtor, entrega, tipo, quantidade]
  'entregas', coalesce((select jsonb_agg(jsonb_build_array(e.ano, e.mes, e.dia, g.i, e.produtor, e.entrega, t.i, e.q) order by e.em, e.id)
      from entregues e left join lugares g on g.id = e.lugar left join tipos t on t.id = e.tipo), '[]'),
  -- [ano, mês, pedidos cadastrados]
  'cadastrados', coalesce((select jsonb_agg(jsonb_build_array(a, m, n) order by a, m) from (
      select extract(year from c.em)::int as a, extract(month from c.em)::int as m, count(*)::int as n
        from (select s.created_at at time zone _fuso as em from public.services s where (select sim from pode)) c
       where _ano is null or (c.em >= make_date(_ano - 1, 1, 1) and c.em < make_date(_ano + 1, 1, 1)) group by 1, 2) x), '[]'),
  'manutencoes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'maquina', q.name, 'descricao', m.description, 'inicio', m.started_at, 'fim', m.ended_at) order by m.started_at desc)
      from public.machinery_maintenance m left join public.machinery q on q.id = m.machinery_id
     where (select sim from pode) and (_ano is null or extract(year from m.started_at at time zone _fuso)::int = _ano)), '[]')
)
$$;
revoke all on function public.analises(integer, text) from public, anon;
grant execute on function public.analises(integer, text) to authenticated, service_role;

-- Atendimentos: filtro pelo mês em que foi finalizado e pelo técnico que fez a visita (o resto da função é o mesmo).
create or replace function public.atendimentos_pagina(
  _aba text, _filtros jsonb default '{}', _ordem text default 'default',
  _limite integer default 10, _pular integer default 0
) returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with f as materialized (
  select coalesce(_filtros->>'busca', '') as busca,
         public.texto_busca(_filtros->>'busca') as busca_texto,
         regexp_replace(coalesce(_filtros->>'busca', ''), '[^0-9]', '', 'g') as busca_numeros,
         nullif(_filtros->>'ano', '')::int as ano,
         nullif(_filtros->>'tipo', '')::uuid as tipo,
         nullif(_filtros->>'categoria', '') as categoria,
         nullif(_filtros->>'status', '') as status,
         nullif(_filtros->>'assentamento', '')::uuid as assentamento,
         nullif(_filtros->>'gleba', '')::uuid as gleba,
         nullif(_filtros->>'de', '')::date as de,
         nullif(_filtros->>'ate', '')::date as ate,
         nullif(_filtros->>'mes', '')::int as mes,      -- 1 a 12: mês em que foi finalizado
         nullif(_filtros->>'dam', '') as dam,
         nullif(_filtros->>'operador', '') as operador, -- id do operador ou do técnico, 'sem', 'desativado' ou 'ninguem' (nem técnico)
         nullif(_filtros->>'grupo', '') as grupo,       -- 'pagos', 'fila', 'falta_pagar' ou 'sem_dam'
         coalesce(nullif(_filtros->>'fuso', ''), 'America/Cuiaba') as fuso
),
-- Quem casa com a busca: nome sem acento, CPF ou telefone.
achados as materialized (
  select p.id from public.producers p, f
   where f.busca <> ''
     and (strpos(public.texto_busca(p.name), f.busca_texto) > 0
       or (f.busca_numeros <> '' and strpos(regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g'), f.busca_numeros) > 0))
  union
  select c.id from public.admin_producer_cpfs() c, f where f.busca <> ''
     -- CPF com ou sem pontuação (a partir de 3 números), como na tela de Produtores.
     and (strpos(c.cpf, f.busca) > 0
       or (length(f.busca_numeros) >= 3 and strpos(regexp_replace(c.cpf, '[^0-9]', '', 'g'), f.busca_numeros) > 0))
),
ativos as materialized (select distinct user_id from public.user_roles where is_active),
-- Ano do atendimento: o da finalização, quando finalizado; senão, o da data marcada.
base as materialized (
  select s.id, s.status, s.demand_type_id, s.producer_id, s.property_id, s.settlement_id, s.scheduled_date,
         s.position, s.dam_issued, s.dam_paid, s.dam_paid_at, s.comunicado_emitido, s.dam_revisao_em, s.posto_revisao_em,
         public.pagou(s.dam_paid, s.posto_pago_em, s.posto_revisao_em, s.posto_sem_data) as pago, coalesce(case when s.dam_paid then s.dam_paid_at end, s.posto_pago_em) as pago_em,
         s.operator_id, s.responsible_technician_id, s.operator_id in (select user_id from ativos) as operador_ativo,
         date_trunc('milliseconds', s.created_at) as criado, date_trunc('milliseconds', s.completed_at) as finalizado,
         date_trunc('milliseconds', coalesce(s.completed_at, s.updated_at)) as mexido,
         case s.status when 'completed' then 'archived' when 'cancelled' then 'cancelled'
              when 'pending' then 'active' when 'in_progress' then 'active' when 'proximo' then 'active' end as aba,
         case when s.status = 'completed' and s.completed_at is not null
              then extract(year from s.completed_at at time zone f.fuso) else extract(year from s.scheduled_date) end::int as ano
    from public.services s, f
),
-- Atendimento aberto acompanha o ano novo: aparece no ano dele e nos seguintes, até ser finalizado ou cancelado.
do_ano as (select b.* from base b, f where f.ano is null or b.ano = f.ano or (b.aba = 'active' and b.ano < f.ano)),
-- Todos os filtros, menos tipo e categoria: é a base dos cartões de contagem.
contaveis as materialized (
  select b.*, d.category as categoria,
         -- Cada atendimento aberto fica em um grupo só. Próximo com operador desativado não está na fila de ninguém.
         case when b.aba <> 'active' then null
              when b.status in ('proximo', 'in_progress') and coalesce(b.operador_ativo, false) then 'fila'
              when b.pago then 'pagos'
              when coalesce(b.dam_issued, false) or coalesce(b.comunicado_emitido, false) or b.dam_revisao_em is not null or b.posto_revisao_em is not null then 'falta_pagar'
              else 'sem_dam' end as grupo
    from do_ano b
    cross join f
    left join public.demand_types d on d.id = b.demand_type_id
   where b.aba = _aba
     and d.category is distinct from 'entregas'
     and (f.busca = '' or b.producer_id in (select id from achados))
     and (f.status is null or b.status = f.status)
     and (f.assentamento is null or b.settlement_id = f.assentamento)
     and (f.de is null or b.scheduled_date >= f.de)
     and (f.ate is null or b.scheduled_date <= f.ate)
     and (f.mes is null or (b.status = 'completed' and extract(month from b.finalizado at time zone f.fuso)::int = f.mes))
     and (f.operador is null
       or (f.operador = 'sem' and b.operator_id is null)
       or (f.operador = 'desativado' and b.operator_id is not null and not b.operador_ativo)
       or (f.operador = 'ninguem' and b.operator_id is null and b.responsible_technician_id is null)
       or coalesce(b.operator_id, b.responsible_technician_id)::text = f.operador)
     and (f.dam is null
       or (f.dam = 'paid' and coalesce(b.dam_paid, false))
       or (f.dam = 'pending' and coalesce(b.dam_issued, false) and not coalesce(b.dam_paid, false))
       or (f.dam = 'comunicado' and coalesce(b.comunicado_emitido, false) and not coalesce(b.dam_issued, false) and not coalesce(b.dam_paid, false)))
     -- Propriedade adicional: vale a gleba dela, não a do cadastro do produtor.
     and (f.gleba is null or f.gleba = coalesce(
           (select case when pp.id is not null then coalesce(pp.gleba_id, '00000000-0000-0000-0000-000000000000') end from public.producer_properties pp where pp.id = b.property_id),
           (select p.gleba_id from public.producers p where p.id = b.producer_id)))
),
-- Também com tipo e categoria: é a base dos números de cada grupo.
do_tipo as materialized (
  select c.*, nullif(a.name, '') as assentamento
    from contaveis c cross join f left join public.settlements a on a.id = c.settlement_id
   where (f.tipo is null or c.demand_type_id = f.tipo) and (f.categoria is null or c.categoria = f.categoria)
),
lista as materialized (select t.* from do_tipo t, f where f.grupo is null or t.grupo = f.grupo),
total as (select count(*)::int as n from lista),
-- Página além do fim (ex.: depois de excluir) volta para a última.
recorte as (
  select case when _limite is null or t.n = 0 then 0 else least(greatest(_pular, 0), ((t.n - 1) / greatest(_limite, 1)) * greatest(_limite, 1)) end as pular from total t
),
ordenada as (
  select l.id, row_number() over (order by
      case when _ordem in ('settlement_asc', 'settlement_desc') then (l.assentamento is null)::int end,
      case when _ordem = 'settlement_asc' then l.assentamento end collate public.nomes_pt,
      case when _ordem = 'settlement_desc' then l.assentamento end collate public.nomes_pt desc nulls last,
      case when _ordem = 'created_desc' then l.criado end desc nulls last,
      case when _ordem = 'created_asc' then l.criado end asc nulls first,
      case when _ordem = 'completed_desc' then l.finalizado end desc nulls last,
      case when _ordem = 'completed_asc' then l.finalizado end asc nulls last,
      case when _ordem = 'dam_paid_desc' and l.dam_paid then l.dam_paid_at end desc nulls last,
      case when _ordem = 'dam_paid_asc' and l.dam_paid then l.dam_paid_at end asc nulls last,
      -- Quem pagou há mais tempo primeiro; sem pagamento, o pedido mais antigo.
      case when _ordem = 'espera' and l.pago then l.pago_em end asc nulls last,
      case when _ordem = 'espera' then l.scheduled_date end asc nulls last,
      -- Ordem padrão da aba (vale também dentro de cada assentamento).
      case when o.padrao and _aba = 'active' then (l.status <> 'proximo')::int end,
      case when o.padrao and _aba = 'active' then (not coalesce(l.dam_issued, false))::int end,
      case when o.padrao and _aba = 'active' and l.status = 'proximo' then coalesce(l.position, 999999) end,
      case when o.padrao and _aba = 'active' then l.scheduled_date end,
      case when o.padrao and _aba <> 'active' then l.mexido end desc nulls last,
      l.criado desc nulls first, l.id
    ) as n
    from lista l cross join (select coalesce(_ordem, 'default') in ('default', 'settlement_asc', 'settlement_desc') as padrao) o
)
select jsonb_build_object(
  'ids', coalesce((select jsonb_agg(o.id order by o.n) from ordenada o, recorte r where o.n > r.pular and (_limite is null or o.n <= r.pular + _limite)), '[]'),
  'total', (select n from total),
  'pular', (select pular from recorte),
  'abas', (select jsonb_build_object('active', count(*) filter (where aba = 'active'), 'archived', count(*) filter (where aba = 'archived'), 'cancelled', count(*) filter (where aba = 'cancelled')) from do_ano),
  'por_tipo', coalesce((select jsonb_object_agg(demand_type_id, q) from (select demand_type_id, count(*) q from contaveis group by 1) t), '{}'),
  'grupos', (select jsonb_build_object('pagos', count(*) filter (where grupo = 'pagos'), 'fila', count(*) filter (where grupo = 'fila'),
                                        'falta_pagar', count(*) filter (where grupo = 'falta_pagar'), 'sem_dam', count(*) filter (where grupo = 'sem_dam')) from do_tipo),
  'espera', (select jsonb_build_object('maior', max((now() at time zone f.fuso)::date - t.pago_em), 'sem_operador', count(*) filter (where t.operator_id is null),
                                        'desativado', count(*) filter (where t.operator_id is not null and not t.operador_ativo)) from do_tipo t, f where t.grupo = 'pagos'),
  -- Quantos cada operador ativo já tem na fila (sem filtro nenhum): ajuda a escolher para quem mandar.
  'fila_por_operador', coalesce((select jsonb_object_agg(operator_id, q) from (select operator_id, count(*) q from base where operador_ativo and status in ('proximo', 'in_progress') group by 1) o), '{}'),
  'anos', coalesce((select jsonb_agg(ano order by ano desc) from (select distinct ano from base where ano is not null) a), '[]')
)
$$;
