-- Entregas: os lotes com os números de cada um, a lista em partes, as métricas e a gravação de uma vez só.
-- As consultas rodam com a permissão de quem chama.

-- 1. A entrada da tela: um cartão por lote, as entregas por mês e as métricas de tudo junto.
create or replace function public.entregas_painel(_ano integer default null, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with d as materialized (
  select x.id, x.producer_id, x.demand_type_id, coalesce(x.settlement_id, p.settlement_id) as lugar, p.settlement_id as mora, x.status,
         (coalesce(x.completed_at, x.created_at) at time zone _fuso)::date as dia, coalesce(x.delivery_date_end, x.delivery_date_start) as marcada
    from public.deliveries x join public.producers p on p.id = x.producer_id
),
i as materialized (
  select it.lot_id, it.quantity, d.* from public.delivery_items it join d on d.id = it.delivery_id
),
por_pessoa as (
  select lot_id, sum(quantity) as q, row_number() over (partition by lot_id order by sum(quantity) desc, producer_id) as n
    from i where status = 'completed' group by lot_id, producer_id
),
cinco as (select lot_id, sum(q) as q from por_pessoa where n <= 5 group by 1),
lotes as (
  select l.id, l.lot_date, l.created_at, jsonb_build_object(
    'id', l.id, 'nome', l.name, 'tipo_id', l.demand_type_id, 'tipo', t.name, 'foto', t.foto_path, 'unidade', l.unit, 'inicial', l.initial_quantity,
    'entregue', coalesce(a.entregue, 0), 'reservado', coalesce(a.reservado, 0), 'restante', l.initial_quantity - coalesce(a.entregue, 0) - coalesce(a.reservado, 0),
    'esperam', coalesce(a.esperam, 0), 'receberam', coalesce(a.receberam, 0), 'lugares', coalesce(a.lugares, 0),
    'primeira', a.primeira, 'ultima', a.ultima, 'mais_antiga', a.mais_antiga, 'cinco', coalesce(c.q, 0),
    'fornecedor', nullif(btrim(l.supplier), ''), 'chegou', l.lot_date, 'notas', nullif(btrim(l.notes), ''), 'tecnico_id', l.responsible_technician_id, 'tecnico', r.name,
    'usa_termo', l.usa_termo_padrao, 'termo_objeto', l.termo_objeto) as j
    from public.delivery_lots l
    left join public.demand_types t on t.id = l.demand_type_id
    left join public.responsible_technicians r on r.id = l.responsible_technician_id
    left join cinco c on c.lot_id = l.id
    left join (select lot_id, sum(quantity) filter (where status = 'completed') as entregue, sum(quantity) filter (where status = 'pending') as reservado,
                 count(*) filter (where status = 'pending')::int as esperam, count(distinct producer_id) filter (where status = 'completed')::int as receberam,
                 count(distinct lugar)::int as lugares, min(dia) filter (where status = 'completed') as primeira, max(dia) filter (where status = 'completed') as ultima,
                 min(marcada) filter (where status = 'pending') as mais_antiga
            from i group by lot_id) a on a.lot_id = l.id
),
-- Só o que foi entregue no período escolhido (sem ano = desde o começo).
e as materialized (select * from d where status = 'completed' and (_ano is null or extract(year from dia) = _ano)),
recebeu as (select distinct producer_id, mora from e),
servido as (
  select distinct s.producer_id from public.services s
   where s.status = 'completed' and s.producer_id is not null and (_ano is null or extract(year from s.completed_at at time zone _fuso) = _ano)
),
vezes as (
  select n, count(*)::int as pessoas from (
    select e.producer_id, count(distinct coalesce(it.lot_id, e.demand_type_id)) as n
      from e left join public.delivery_items it on it.delivery_id = e.id group by 1) z group by n
)
select jsonb_build_object(
  'lotes', coalesce((select jsonb_agg(j order by lot_date desc nulls last, created_at desc, id) from lotes), '[]'::jsonb),
  'meses', coalesce((select jsonb_agg(jsonb_build_object('ano', a, 'mes', m, 'n', n) order by a, m)
              from (select extract(year from dia)::int as a, extract(month from dia)::int as m, count(*)::int as n from d where status = 'completed' group by 1, 2) z), '[]'::jsonb),
  'faltam', (select count(*) from d where status = 'pending'),
  'entregues', (select count(*) from d where status = 'completed'),
  'atrasadas', (select count(*) from d where status = 'pending' and marcada < (now() at time zone _fuso)::date),
  'mais_antiga', (select min(marcada) from d where status = 'pending'),
  'sem_lote', (select count(*) from d where not exists (select 1 from i where i.id = d.id)),
  'sem_termo', (select count(*) from d where status = 'completed' and not exists (select 1 from public.delivery_documents x where x.delivery_id = d.id)),
  'alcance', jsonb_build_object('todos', (select count(*) from public.producers), 'entrega', (select count(*) from recebeu),
     'servico', (select count(*) from servido s where not exists (select 1 from recebeu r where r.producer_id = s.producer_id))),
  'vezes', coalesce((select jsonb_agg(jsonb_build_object('lotes', n, 'pessoas', pessoas) order by n) from vezes), '[]'::jsonb),
  'tipos', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'nome', t.name, 'n', z.n) order by z.n desc, t.name)
              from (select demand_type_id as id, count(*)::int as n from e group by 1) z left join public.demand_types t on t.id = z.id), '[]'::jsonb),
  'lugares', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.name, 'todos', p.n, 'receberam', coalesce(r.n, 0)) order by s.name)
              from public.settlements s join (select settlement_id, count(*)::int as n from public.producers group by 1) p on p.settlement_id = s.id
              left join (select mora, count(*)::int as n from recebeu group by 1) r on r.mora = s.id), '[]'::jsonb)
)
$$;

-- 2. Um lote por dentro: por dia, por quantidade e por assentamento.
create or replace function public.entregas_do_lote(_lote uuid, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with i as materialized (
  select x.producer_id, coalesce(x.settlement_id, p.settlement_id) as lugar, it.quantity as q, (coalesce(x.completed_at, x.created_at) at time zone _fuso)::date as dia
    from public.delivery_items it join public.deliveries x on x.id = it.delivery_id join public.producers p on p.id = x.producer_id
   where it.lot_id = _lote and x.status = 'completed'
)
select jsonb_build_object(
  'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'n', n, 'q', q) order by dia) from (select dia, count(*)::int as n, sum(q) as q from i group by 1) z), '[]'::jsonb),
  'pessoas', coalesce((select jsonb_agg(jsonb_build_object('q', q, 'n', n) order by q) from (select q, count(*)::int as n from (select sum(q) as q from i group by producer_id) y group by 1) z), '[]'::jsonb),
  'lugares', coalesce((select jsonb_agg(jsonb_build_object('id', z.lugar, 'nome', s.name, 'pessoas', z.n, 'q', z.q) order by z.q desc, s.name)
     from (select lugar, count(distinct producer_id)::int as n, sum(q) as q from i group by 1) z left join public.settlements s on s.id = z.lugar), '[]'::jsonb)
)
$$;

-- 3. A lista, em partes. O total e o que falta são de todo o filtro, não só da parte que veio.
create or replace function public.entregas_lista(_filtros jsonb default '{}', _limite integer default 30, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with f as materialized (
  select coalesce(_filtros->>'busca', '') as busca, public.texto_busca(_filtros->>'busca') as busca_texto,
         regexp_replace(coalesce(_filtros->>'busca', ''), '[^0-9]', '', 'g') as busca_numeros,
         nullif(_filtros->>'situacao', '') as situacao, nullif(_filtros->>'assentamento', '')::uuid as assentamento, nullif(_filtros->>'produtor', '')::uuid as produtor,
         _filtros->>'lote' = 'nenhum' as sem_lote, nullif(nullif(_filtros->>'lote', ''), 'nenhum')::uuid as lote,
         nullif(_filtros->>'ano', '')::int as ano, nullif(_filtros->>'mes', '')::int as mes,
         nullif(_filtros->>'so', '') as so, nullif(_filtros->>'ordem', '') as ordem
),
pelo_cpf as materialized (
  select c.id from public.admin_producer_cpfs() c, f
   where length(f.busca_numeros) >= 3 and strpos(regexp_replace(c.cpf, '[^0-9]', '', 'g'), f.busca_numeros) > 0
),
itens as materialized (
  select it.delivery_id, sum(it.quantity) as q, max(it.quantity) filter (where it.lot_id = f.lote) as q_lote, coalesce(bool_or(it.lot_id = f.lote), false) as no_lote,
         jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.name, 'q', it.quantity, 'unidade', l.unit) order by l.name, l.id) as lotes
    from public.delivery_items it join public.delivery_lots l on l.id = it.lot_id cross join f group by 1
),
repetem as materialized (
  select x.producer_id from public.deliveries x left join public.delivery_items it on it.delivery_id = x.id, f
   where f.so = 'repetiram' and x.status = 'completed' and (f.ano is null or extract(year from coalesce(x.completed_at, x.created_at) at time zone _fuso) = f.ano)
   group by 1 having count(distinct coalesce(it.lot_id, x.demand_type_id)) > 1
),
base as materialized (
  select x.id, x.producer_id, p.name as produtor, x.demand_type_id, x.status, coalesce(x.settlement_id, p.settlement_id) as lugar_id, s.name as lugar,
         case when x.status = 'completed' then (coalesce(x.completed_at, x.created_at) at time zone _fuso)::date end as dia, coalesce(x.delivery_date_end, x.delivery_date_start) as marcada,
         coalesce(i.q_lote, i.q, x.quantity) as q, coalesce(i.lotes, '[]'::jsonb) as lotes, x.created_at,
         exists (select 1 from public.delivery_documents a where a.delivery_id = x.id) as termo
    from public.deliveries x join public.producers p on p.id = x.producer_id left join itens i on i.delivery_id = x.id
    left join public.settlements s on s.id = coalesce(x.settlement_id, p.settlement_id) cross join f
   where (f.lote is null or i.no_lote) and (not coalesce(f.sem_lote, false) or i.delivery_id is null)
     and (f.assentamento is null or coalesce(x.settlement_id, p.settlement_id) = f.assentamento) and (f.produtor is null or x.producer_id = f.produtor)
     and (f.busca = '' or strpos(public.texto_busca(p.name), f.busca_texto) > 0
       or (length(f.busca_numeros) >= 3 and strpos(regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g'), f.busca_numeros) > 0)
       or p.id in (select id from pelo_cpf))
),
b as materialized (
  select base.* from base, f
   where (f.ano is null or extract(year from dia) = f.ano) and (f.mes is null or extract(month from dia) = f.mes)
     and case f.so when 'sem_termo' then status = 'completed' and not termo when 'repetiram' then status = 'completed' and producer_id in (select producer_id from repetem) else true end
),
lista as materialized (
  select b.*, row_number() over (order by
      case when f.ordem = 'lugar' then public.texto_busca(b.lugar) end nulls last,
      case when f.ordem = 'maiores' then q end desc nulls last,
      case when f.ordem = 'nome' or f.so = 'repetiram' then public.texto_busca(b.produtor) end,
      (status = 'pending') desc, case when status = 'pending' then marcada end nulls last, case when f.ordem = 'lugar' then public.texto_busca(b.produtor) end, dia desc, created_at desc, id) as n
    from b, f where f.situacao is null or b.status = case f.situacao when 'falta' then 'pending' when 'entregue' then 'completed' end
)
select jsonb_build_object(
  'total', (select count(*) from lista), 'faltam', (select count(*) from lista where status = 'pending'), 'pessoas', (select count(distinct producer_id) from lista),
  'itens', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'produtor_id', l.producer_id, 'produtor', l.produtor, 'tipo', t.name, 'foto', t.foto_path, 'lotes', l.lotes, 'q', l.q,
      'lugar_id', l.lugar_id, 'lugar', l.lugar, 'feita', l.status = 'completed', 'dia', l.dia, 'marcada', l.marcada, 'termo', l.termo) order by l.n)
    from lista l left join public.demand_types t on t.id = l.demand_type_id where _limite is null or l.n <= _limite), '[]'::jsonb)
)
$$;

-- 4. Grava uma ou várias entregas de uma vez: ou tudo, ou nada.
--    Antes a tela apagava os lotes e gravava de novo; se algo falhasse no meio, o estoque ficava errado.
--    Sem "itens" no pedido, os lotes da entrega ficam como estão.
create or replace function public.salvar_entregas(_entregas jsonb)
returns uuid[]
language plpgsql security invoker set search_path to 'public' as $$
declare
  e jsonb; x public.deliveries; ids uuid[] := '{}'; alvo uuid; produtor uuid; tipo uuid; itens jsonb; soma numeric; feito timestamptz; nome text; n int;
begin
  if jsonb_typeof(_entregas) is distinct from 'array' or jsonb_array_length(_entregas) = 0 then raise exception 'Entrega: nada para salvar.'; end if;
  -- Quem mexe no mesmo lote espera a vez: duas pessoas não gastam o mesmo saldo.
  perform 1 from public.delivery_lots l where l.id in (select (i->>'lote')::uuid from jsonb_array_elements(_entregas) y, jsonb_array_elements(case when jsonb_typeof(y->'itens') = 'array' then y->'itens' else '[]' end) i) order by l.id for update;
  for e in select value from jsonb_array_elements(_entregas) loop
    alvo := nullif(e->>'id', '')::uuid; produtor := (e->>'produtor')::uuid; tipo := (e->>'tipo')::uuid;
    itens := case when jsonb_typeof(e->'itens') = 'array' then e->'itens' end;
    feito := ((e->>'dia')::date + time '12:00') at time zone 'UTC';
    x := null;
    if alvo is not null then
      select * into x from public.deliveries where id = alvo for update;
      if x.id is null then raise exception 'Entrega: ela não existe mais. Atualize a tela.'; end if;
      if itens is null and x.demand_type_id is distinct from tipo then raise exception 'Entrega: ao trocar o tipo, escolha o lote de novo.'; end if;
      -- Lista vazia sem trocar o tipo é tela que ainda não carregou, não um pedido para tirar o lote.
      if itens = '[]' and x.demand_type_id = tipo and exists (select 1 from public.delivery_items where delivery_id = alvo) then raise exception 'Entrega: escolha o lote.'; end if;
    end if;
    if itens is not null then
      if exists (select 1 from jsonb_array_elements(itens) i where coalesce((i->>'q')::numeric, 0) <= 0) then raise exception 'Entrega: informe a quantidade de cada lote.'; end if;
      select count(*) into n from jsonb_array_elements(itens) i join public.delivery_lots l on l.id = (i->>'lote')::uuid and l.demand_type_id = tipo;
      if n <> jsonb_array_length(itens) then raise exception 'Entrega: o lote escolhido não é deste tipo.'; end if;
    end if;
    -- Uma pessoa entra uma vez em cada lote.
    select l.name into nome from public.delivery_items it join public.deliveries o on o.id = it.delivery_id join public.delivery_lots l on l.id = it.lot_id
     where o.producer_id = produtor and o.id is distinct from alvo
       and it.lot_id in (select (i->>'lote')::uuid from jsonb_array_elements(coalesce(itens, '[]')) i union select k.lot_id from public.delivery_items k where itens is null and k.delivery_id = alvo) limit 1;
    if nome is not null then raise exception 'Entrega: este produtor já está no lote "%". Mude a entrega que já existe.', nome; end if;

    soma := case when itens is null then (select sum(quantity) from public.delivery_items where delivery_id = alvo) else (select sum((i->>'q')::numeric) from jsonb_array_elements(itens) i) end;
    soma := coalesce(soma, (e->>'quantidade')::numeric);
    if coalesce(soma, 0) <= 0 then raise exception 'Entrega: informe a quantidade.'; end if;

    if alvo is null then
      insert into public.deliveries (producer_id, demand_type_id, settlement_id, quantity, notes, delivery_date_start, delivery_date_end, status, completed_at, created_by)
      values (produtor, tipo, (select settlement_id from public.producers where id = produtor), soma, nullif(btrim(e->>'notas'), ''), (e->>'inicio')::date, (e->>'fim')::date,
              case when feito is null then 'pending' else 'completed' end, feito, auth.uid()) returning id into alvo;
    else
      update public.deliveries set producer_id = produtor, demand_type_id = tipo, quantity = soma, notes = nullif(btrim(e->>'notas'), ''),
        -- O lugar fica como era; só muda se a pessoa mudar.
        settlement_id = case when x.producer_id = produtor and x.settlement_id is not null then x.settlement_id else (select settlement_id from public.producers where id = produtor) end,
        delivery_date_start = (e->>'inicio')::date, delivery_date_end = (e->>'fim')::date,
        status = case when feito is null then x.status else 'completed' end, completed_at = coalesce(feito, x.completed_at) where id = alvo;
      get diagnostics n = row_count;
      if n = 0 then raise exception 'new row violates row-level security policy' using errcode = '42501'; end if;
    end if;
    if itens is not null then
      delete from public.delivery_items where delivery_id = alvo and lot_id not in (select (i->>'lote')::uuid from jsonb_array_elements(itens) i);
      update public.delivery_items k set quantity = (i->>'q')::numeric from jsonb_array_elements(itens) i where k.delivery_id = alvo and k.lot_id = (i->>'lote')::uuid and k.quantity <> (i->>'q')::numeric;
      insert into public.delivery_items (delivery_id, lot_id, quantity)
      select alvo, (i->>'lote')::uuid, (i->>'q')::numeric from jsonb_array_elements(itens) i where not exists (select 1 from public.delivery_items k where k.delivery_id = alvo and k.lot_id = (i->>'lote')::uuid);
    end if;
    ids := ids || alvo;
  end loop;
  return ids;
end $$;

do $$ declare f text; begin
  foreach f in array array['entregas_painel(integer,text)', 'entregas_do_lote(uuid,text)', 'entregas_lista(jsonb,integer,text)', 'salvar_entregas(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
