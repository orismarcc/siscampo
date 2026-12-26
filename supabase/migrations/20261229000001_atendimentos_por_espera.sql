-- Atendimentos por espera: filtro por operador, grupos dos abertos (pagaram e esperam, na fila,
-- falta pagar, sem DAM) e ordem por tempo de espera. Quem não pede nada disso recebe o mesmo de antes.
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
         nullif(_filtros->>'dam', '') as dam,
         nullif(_filtros->>'operador', '') as operador, -- id, 'sem' ou 'desativado'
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
         s.position, s.dam_issued, s.dam_paid, s.dam_paid_at, s.comunicado_emitido, s.dam_revisao_em,
         s.operator_id, s.operator_id in (select user_id from ativos) as operador_ativo,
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
              when coalesce(b.dam_paid, false) then 'pagos'
              when coalesce(b.dam_issued, false) or coalesce(b.comunicado_emitido, false) or b.dam_revisao_em is not null then 'falta_pagar'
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
     and (f.operador is null
       or (f.operador = 'sem' and b.operator_id is null)
       or (f.operador = 'desativado' and b.operator_id is not null and not b.operador_ativo)
       or b.operator_id::text = f.operador)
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
      case when _ordem = 'espera' and l.dam_paid then l.dam_paid_at end asc nulls last,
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
  'espera', (select jsonb_build_object('maior', max((now() at time zone f.fuso)::date - t.dam_paid_at::date), 'sem_operador', count(*) filter (where t.operator_id is null),
                                        'desativado', count(*) filter (where t.operator_id is not null and not t.operador_ativo)) from do_tipo t, f where t.grupo = 'pagos'),
  -- Quantos cada operador ativo já tem na fila (sem filtro nenhum): ajuda a escolher para quem mandar.
  'fila_por_operador', coalesce((select jsonb_object_agg(operator_id, q) from (select operator_id, count(*) q from base where operador_ativo and status in ('proximo', 'in_progress') group by 1) o), '{}'),
  'anos', coalesce((select jsonb_agg(ano order by ano desc) from (select distinct ano from base where ano is not null) a), '[]')
)
$$;
