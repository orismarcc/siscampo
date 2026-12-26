-- Combustível pago direto no posto (sem DAM), data do comunicado e as consultas da tela de DAMs.
-- O dinheiro do posto não passa pela Prefeitura: fica em colunas próprias e nunca entra nas somas das DAMs.
alter table public.services
  add column if not exists comunicado_em date,
  add column if not exists posto_pago_em date,
  add column if not exists posto_valor numeric,
  add column if not exists posto_comprovante text, -- caminho no bucket privado dam-receipts
  add column if not exists posto_registrado_por uuid references auth.users(id) on delete set null,
  add column if not exists posto_revisao_em timestamptz; -- informado pelo Coordenador, falta confirmar

alter table public.services drop constraint if exists services_posto_completo;
alter table public.services add constraint services_posto_completo check (
  (posto_pago_em is null and posto_valor is null and posto_comprovante is null and posto_revisao_em is null)
  or (posto_pago_em is not null and posto_valor > 0 and posto_comprovante is not null));

-- "Produtor desistiu" também é motivo de devolução.
alter table public.services drop constraint if exists services_restituicao_motivo_check;
alter table public.services add constraint services_restituicao_motivo_check
  check (restituicao_motivo is null or restituicao_motivo in ('climatica', 'area_inadequada', 'desistencia'));

-- Data dos comunicados já emitidos, tirada do histórico. Só preenche a coluna nova: os gatilhos ficam
-- parados durante o preenchimento para não mexer na data de alteração dos atendimentos.
do $$ begin
  alter table public.services disable trigger user;
  update public.services s set comunicado_em = h.dia
    from (select record_id, max((changed_at at time zone 'America/Cuiaba')::date) as dia
            from public.audit_log
           where table_name = 'services' and new_data->>'comunicado_emitido' = 'true'
             and coalesce(old_data->>'comunicado_emitido', 'false') <> 'true' group by 1) h
   where h.record_id = s.id and s.comunicado_emitido and s.comunicado_em is null;
  alter table public.services enable trigger user;
end $$;

-- Uma regra só para "já pagou": DAM paga, ou combustível pago no posto e confirmado.
create or replace function public.pagou(_dam_paga boolean, _posto_em date, _posto_revisao timestamptz) returns boolean
language sql immutable set search_path to 'public' as $$ select coalesce(_dam_paga, false) or (_posto_em is not null and _posto_revisao is null) $$;
revoke all on function public.pagou(boolean, date, timestamptz) from public, anon;
grant execute on function public.pagou(boolean, date, timestamptz) to authenticated, service_role;

create or replace function public.trg_services_comunicado_em() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if not coalesce(new.comunicado_emitido, false) then new.comunicado_em := null;
  elsif tg_op = 'INSERT' then new.comunicado_em := coalesce(new.comunicado_em, (now() at time zone 'America/Cuiaba')::date);
  elsif not coalesce(old.comunicado_emitido, false) then new.comunicado_em := (now() at time zone 'America/Cuiaba')::date;
  else new.comunicado_em := old.comunicado_em; end if;
  return new;
end $$;
drop trigger if exists services_comunicado_em on public.services;
create trigger services_comunicado_em before insert or update of comunicado_emitido, comunicado_em on public.services
  for each row execute function public.trg_services_comunicado_em();

-- Pagamento no posto: guarda quem registrou. Do Coordenador, fica em revisão até alguém confirmar.
create or replace function public.trg_services_posto() returns trigger
language plpgsql set search_path to 'public' as $$
declare
  antes_em date; antes_valor numeric; antes_arquivo text; antes_por uuid; antes_revisao timestamptz;
  coordenador boolean := auth.uid() is not null and not public.eh_admin_pleno();
  mudou boolean;
begin
  if tg_op = 'UPDATE' then
    antes_em := old.posto_pago_em; antes_valor := old.posto_valor; antes_arquivo := old.posto_comprovante;
    antes_por := old.posto_registrado_por; antes_revisao := old.posto_revisao_em;
  end if;
  mudou := (new.posto_pago_em, new.posto_valor, new.posto_comprovante) is distinct from (antes_em, antes_valor, antes_arquivo);
  if coordenador and antes_em is not null and antes_revisao is null and mudou then
    raise exception 'Coordenadores não podem alterar um pagamento no posto já confirmado.' using errcode = 'check_violation';
  end if;
  if new.posto_pago_em is null then
    new.posto_registrado_por := null; new.posto_revisao_em := null;
    return new;
  end if;
  if mudou and (new.posto_pago_em < date '2020-01-01' or new.posto_pago_em > (now() at time zone 'America/Cuiaba')::date + 1) then
    raise exception 'Confira a data do pagamento.' using errcode = 'check_violation';
  end if;
  new.posto_registrado_por := case when antes_em is null then coalesce(auth.uid(), new.posto_registrado_por) else antes_por end;
  if coordenador then new.posto_revisao_em := case when mudou then now() else antes_revisao end; end if;
  return new;
end $$;
drop trigger if exists services_posto on public.services;
create trigger services_posto before insert or update of posto_pago_em, posto_valor, posto_comprovante, posto_registrado_por, posto_revisao_em on public.services
  for each row execute function public.trg_services_posto();

-- Data de pagamento digitada errada (ano 0026) não entra mais.
create or replace function public.trg_services_dam_data() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.dam_paid_at < date '2000-01-01' and (tg_op = 'INSERT' or new.dam_paid_at is distinct from old.dam_paid_at) then
    raise exception 'Confira a data do pagamento.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists services_dam_data on public.services;
create trigger services_dam_data before insert or update of dam_paid_at on public.services
  for each row execute function public.trg_services_dam_data();

-- Cancelado com o dinheiro já devolvido não reabre como "DAM paga".
create or replace function public.trg_services_nao_reabrir_devolvido() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if old.status = 'cancelled' and new.status <> 'cancelled' and old.restituicao_status = 'confirmada' then
    raise exception 'O dinheiro deste atendimento já foi devolvido ao produtor. Cadastre um atendimento novo.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists services_nao_reabrir_devolvido on public.services;
create trigger services_nao_reabrir_devolvido before update of status on public.services
  for each row execute function public.trg_services_nao_reabrir_devolvido();

-- ─── Tela de DAMs ───────────────────────────────────────────────────────────
-- Cada movimento em uma linha, já na lista em que aparece. O posto tem lista própria.
create or replace function public.dams_movimentos(_fuso text default 'America/Cuiaba')
returns table (lista text, id uuid, valor numeric, dia date)
language sql stable security invoker set search_path to 'public' as $$
with s as materialized (
  select s.*, d.category as categoria, public.pagou(s.dam_paid, s.posto_pago_em, s.posto_revisao_em) as pago
    from public.services s left join public.demand_types d on d.id = s.demand_type_id
   where (select public.eh_admin_pleno())
)
select 'pagos', s.id, s.dam_value, s.dam_paid_at from s where s.dam_paid
union all
select 'devolvidos', s.id, s.restituicao_valor, (s.restituicao_confirmada_em at time zone _fuso)::date from s where s.dam_paid and s.restituicao_status = 'confirmada'
union all
select 'devolver', s.id, s.restituicao_valor, (s.cancelled_at at time zone _fuso)::date from s where s.status = 'cancelled' and s.restituicao_status = 'pendente'
union all
select 'receber', s.id, s.dam_value, coalesce(s.comunicado_em, s.dam_issued_at) from s
 where s.status <> 'cancelled' and not s.pago and s.dam_revisao_em is null and s.posto_revisao_em is null and (s.comunicado_emitido or s.dam_issued)
union all
select 'confirmar', s.id, s.dam_value, s.dam_revisao_pago_em from s where not coalesce(s.dam_paid, false) and s.dam_revisao_em is not null
union all
select 'confirmar', s.id, s.posto_valor, s.posto_pago_em from s where s.posto_revisao_em is not null and not (s.dam_revisao_em is not null and not coalesce(s.dam_paid, false))
union all
select 'posto', s.id, s.posto_valor, s.posto_pago_em from s where s.posto_pago_em is not null and s.posto_revisao_em is null
union all
-- Para escolher quem está pagando agora.
select 'registrar', s.id, s.dam_value, coalesce(s.comunicado_em, s.dam_issued_at) from s
 where s.status <> 'cancelled' and not s.pago and s.dam_revisao_em is null and s.posto_revisao_em is null
   and s.categoria is distinct from 'entregas' and s.categoria is distinct from 'assistencia_tecnica'
$$;
revoke all on function public.dams_movimentos(text) from public, anon;
grant execute on function public.dams_movimentos(text) to authenticated, service_role;

create or replace function public.dams_resumo(_ano integer default null, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with m as materialized (select * from public.dams_movimentos(_fuso)),
ano as (select coalesce(_ano, extract(year from now() at time zone _fuso)::int) as n),
mes as (
  select extract(month from m.dia)::int as mes,
         count(*) filter (where lista = 'pagos')::int as q, coalesce(sum(valor) filter (where lista = 'pagos'), 0) as pago,
         count(*) filter (where lista = 'devolvidos')::int as qd, coalesce(sum(valor) filter (where lista = 'devolvidos'), 0) as devolvido
    from m, ano where lista in ('pagos', 'devolvidos') and m.dia >= make_date(ano.n, 1, 1) and m.dia < make_date(ano.n + 1, 1, 1) group by 1
)
select jsonb_build_object(
  'ano', (select n from ano),
  'anos', coalesce((select jsonb_agg(a order by a desc) from (select distinct extract(year from dia)::int a from m where lista in ('pagos', 'devolvidos', 'posto') and dia >= date '2000-01-01') x), '[]'),
  'meses', (select jsonb_agg(jsonb_build_object('pago', coalesce(x.pago, 0), 'total', coalesce(x.q, 0), 'devolvido', coalesce(x.devolvido, 0), 'devolucoes', coalesce(x.qd, 0)) order by g) from generate_series(1, 12) g left join mes x on x.mes = g),
  'receber', (select jsonb_build_object('valor', coalesce(sum(m.valor), 0), 'total', count(*), 'feitos', count(*) filter (where s.status = 'completed'), 'valor_feitos', coalesce(sum(m.valor) filter (where s.status = 'completed'), 0)) from m join public.services s on s.id = m.id where lista = 'receber'),
  'devolver', (select jsonb_build_object('valor', coalesce(sum(m.valor), 0), 'total', count(*), 'sem_oficio', count(*) filter (where s.restituicao_oficio is null)) from m join public.services s on s.id = m.id where lista = 'devolver'),
  'confirmar', (select jsonb_build_object('valor', coalesce(sum(valor), 0), 'total', count(*)) from m where lista = 'confirmar'),
  'posto', (select jsonb_build_object('total', count(*)) from m, ano where lista = 'posto' and extract(year from dia) = ano.n),
  -- Pagamento sem data ou com o ano errado: não cabe em mês nenhum, precisa ser corrigido.
  'data_errada', (select jsonb_build_object('valor', coalesce(sum(valor), 0), 'total', count(*)) from m where lista = 'pagos' and (dia is null or dia < date '2000-01-01'))
)
$$;
revoke all on function public.dams_resumo(integer, text) from public, anon;
grant execute on function public.dams_resumo(integer, text) to authenticated, service_role;

create or replace function public.dams_lista(_lista text, _ano integer default null, _mes integer default null, _busca text default '',
  _limite integer default 30, _pular integer default 0, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with q as (select public.texto_busca(coalesce(_busca, '')) as texto, regexp_replace(coalesce(_busca, ''), '[^0-9]', '', 'g') as numeros),
achados as materialized (
  select p.id from public.producers p, q where q.texto <> '' and strpos(public.texto_busca(p.name), q.texto) > 0
  union
  select c.id from public.admin_producer_cpfs() c, q where length(q.numeros) >= 3 and strpos(regexp_replace(c.cpf, '[^0-9]', '', 'g'), q.numeros) > 0
),
l as materialized (
  select m.valor, m.dia, s.*, s.status = 'completed' as feito
    from public.dams_movimentos(_fuso) m join public.services s on s.id = m.id cross join q
   where m.lista = case when _lista = 'data_errada' then 'pagos' else _lista end
     and (_lista <> 'data_errada' or m.dia is null or m.dia < date '2000-01-01')
     and (_ano is null or extract(year from m.dia) = _ano) and (_mes is null or extract(month from m.dia) = _mes)
     and (q.texto = '' or s.producer_id in (select id from achados))
),
pagina as (
  select l.*, p.name as produtor, row_number() over (order by
      case when _lista = 'receber' then (not l.feito)::int when _lista = 'devolver' then (l.restituicao_oficio is not null)::int
           when _lista = 'registrar' then (l.dia is null)::int end,
      case when _lista in ('receber', 'devolver', 'confirmar', 'data_errada') then l.dia end asc nulls last,
      case when _lista in ('pagos', 'devolvidos', 'posto') then l.dia end desc nulls last,
      p.name collate public.nomes_pt, l.scheduled_date, l.id) as n
    from l left join public.producers p on p.id = l.producer_id
)
select jsonb_build_object(
  'total', (select count(*) from l),
  'valor', (select coalesce(sum(valor), 0) from l),
  'itens', coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'produtor', x.produtor, 'tipo', d.name, 'lugar', a.name, 'valor', x.valor, 'dia', x.dia, 'status', x.status, 'horas', x.worked_hours,
      'pedido_em', x.scheduled_date, 'dam_valor', x.dam_value, 'dam_emitida', coalesce(x.dam_issued, false), 'comprovante', x.dam_receipt_url,
      'comunicado', coalesce(x.comunicado_emitido, false), 'motivo', x.cancellation_reason, 'oficio', x.restituicao_oficio, 'oficio_em', (x.restituicao_solicitada_em at time zone _fuso)::date,
      'posto', x.posto_pago_em is not null, 'posto_comprovante', x.posto_comprovante, 'revisao_do_posto', x.posto_revisao_em is not null and x.dam_revisao_em is null,
      'informado_por', (select pr.name from public.profiles pr where pr.id = coalesce(x.dam_revisao_por, x.posto_registrado_por))) order by x.n)
    from pagina x left join public.demand_types d on d.id = x.demand_type_id left join public.settlements a on a.id = x.settlement_id
   where x.n > greatest(_pular, 0) and x.n <= greatest(_pular, 0) + least(greatest(_limite, 1), 1000)), '[]')
)
$$;
revoke all on function public.dams_lista(text, integer, integer, text, integer, integer, text) from public, anon;
grant execute on function public.dams_lista(text, integer, integer, text, integer, integer, text) to authenticated, service_role;

-- Atendimentos e Painel: quem pagou no posto também já pagou. O resto é igual ao que estava.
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
         s.position, s.dam_issued, s.dam_paid, s.dam_paid_at, s.comunicado_emitido, s.dam_revisao_em, s.posto_revisao_em,
         public.pagou(s.dam_paid, s.posto_pago_em, s.posto_revisao_em) as pago, coalesce(case when s.dam_paid then s.dam_paid_at end, s.posto_pago_em) as pago_em,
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

create or replace function public.painel_resumo(_ano integer default null, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with hoje as materialized (select (now() at time zone _fuso)::date as dia),
ativos as materialized (select distinct user_id from public.user_roles where is_active),
operadores as materialized (select distinct user_id from public.user_roles where is_active and role = 'operator'),
base as materialized (
  select s.id, s.status, s.settlement_id, s.demand_type_id, s.operator_id, s.appointment_date, public.pagou(s.dam_paid, s.posto_pago_em, s.posto_revisao_em) as pago, coalesce(case when s.dam_paid then s.dam_paid_at end, s.posto_pago_em) as pago_em,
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
  select * from abertos where pago and not (status in ('proximo', 'in_progress') and operador_ativo)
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
  select e.settlement_id, l.name as nome, count(*)::int as total, max(hoje.dia - e.pago_em) as maior
    from espera e cross join hoje left join public.settlements l on l.id = e.settlement_id group by 1, 2
)
select jsonb_build_object(
  'ano', (select n from ano),
  'anos', coalesce((select jsonb_agg(a order by a desc) from (select distinct extract(year from fim)::int a from base where fim is not null) x), '[]'),
  'meses', (select jsonb_agg(coalesce(p.q, 0) order by m) from generate_series(1, 12) m left join por_mes p on p.mes = m),
  'visitas', (select jsonb_build_object('total', count(*), 'mais_antiga', min(appointment_date)) from visitas),
  'espera', (select jsonb_build_object('total', count(*), 'maior', max(hoje.dia - e.pago_em), 'sem_quem_atenda', count(*) filter (where not e.operador_ativo)) from espera e, hoje),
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

notify pgrst, 'reload schema';
