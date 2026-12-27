-- SEFAZ no balcão: achar a pessoa, registrar sem repetir, a lista do dia ou do mês e o ano em meses.
-- As consultas rodam com a permissão de quem chama: só o escritório lê.

create index if not exists idx_sefaz_services_data on public.sefaz_services (service_date);

-- Excluir uma pessoa apagava junto todos os atendimentos dela. Agora o banco recusa.
alter table public.sefaz_services drop constraint if exists sefaz_services_sefaz_producer_id_fkey;
alter table public.sefaz_services add constraint sefaz_services_sefaz_producer_id_fkey foreign key (sefaz_producer_id) references public.sefaz_producers(id) on delete restrict;

-- 1. A pessoa combina com o que foi digitado? Todas as palavras, em qualquer ordem; ou os números do documento ou do telefone.
create or replace function public.sefaz_combina(_texto text, _documento text, _telefone text, _busca text)
returns boolean
language sql immutable security invoker set search_path to 'public' as $$
  select b.q = ''
      or not exists (select 1 from regexp_split_to_table(b.q, '\s+') p where strpos(b.t, p) = 0)
      or (b.q !~ '[a-z]' and length(b.n) >= 3 and (strpos(regexp_replace(coalesce(_documento, ''), '\D', '', 'g'), b.n) > 0 or strpos(regexp_replace(coalesce(_telefone, ''), '\D', '', 'g'), b.n) > 0))
    from (select public.texto_busca(btrim(_busca)) as q, public.texto_busca(_texto) as t, regexp_replace(coalesce(_busca, ''), '\D', '', 'g') as n) b
$$;

-- 2. Quem chegou? Sem nada digitado, os que mais vieram nos últimos 6 meses.
create or replace function public.sefaz_achar(_busca text, _dia date, _limite integer default 6)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with q as (select public.texto_busca(btrim(_busca)) as t),
p as materialized (
  select x.id, btrim(x.name) as nome, coalesce(s.name, nullif(btrim(x.settlement), ''), nullif(btrim(x.location), '')) as lugar, public.texto_busca(btrim(x.name)) as chave
    from public.sefaz_producers x left join public.settlements s on s.id = x.settlement_id
   where public.sefaz_combina(concat_ws(' ', x.name, s.name, x.settlement, x.location), x.cpf, x.phone, _busca)
),
v as (select sefaz_producer_id as id, count(*) filter (where service_date > _dia - 183) as vezes, max(service_date) as ultima,
         jsonb_agg(service_type) filter (where service_date = _dia) as no_dia from public.sefaz_services where sefaz_producer_id in (select id from p) group by 1),
parte as (
  select p.id, p.nome, p.lugar, v.ultima, coalesce(v.no_dia, '[]'::jsonb) as no_dia,
         row_number() over (order by case when q.t = '' then 0 when p.chave = q.t then 0 when strpos(p.chave, q.t) = 1 then 1 when strpos(p.chave, q.t) > 0 then 2 else 3 end, coalesce(v.vezes, 0) desc, p.chave, p.id) as n
    from p cross join q left join v on v.id = p.id
)
select jsonb_build_object('total', (select count(*) from p),
  'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'lugar', lugar, 'ultima', ultima, 'no_dia', no_dia) order by n) from parte where n <= least(greatest(coalesce(_limite, 6), 1), 1000)), '[]'::jsonb))
$$;

-- 3. Os atendimentos de um dia ou de um mês. A soma é de tudo; a busca só muda a lista.
create or replace function public.sefaz_lista(_de date, _ate date, _busca text default '', _limite integer default 50)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with a as materialized (
  select x.id, x.sefaz_producer_id as pessoa, btrim(p.name) as nome, coalesce(s.name, nullif(btrim(p.settlement), ''), nullif(btrim(p.location), '')) as lugar, x.service_type as tipo, x.service_date as dia, nullif(btrim(x.notes), '') as nota, x.created_at,
         public.sefaz_combina(concat_ws(' ', p.name, s.name, p.settlement, p.location), p.cpf, p.phone, _busca) as achado
    from public.sefaz_services x join public.sefaz_producers p on p.id = x.sefaz_producer_id left join public.settlements s on s.id = p.settlement_id
   where x.service_date between _de and _ate
),
parte as (select * from a where achado order by dia desc, created_at desc, id limit least(greatest(coalesce(_limite, 50), 1), 1000))
select jsonb_build_object('total', (select count(*) from a), 'pessoas', (select count(distinct pessoa) from a), 'achados', (select count(*) from a where achado),
  'tipos', coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) as n from a group by 1) t), '{}'::jsonb),
  'itens', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'pessoa', pessoa, 'nome', nome, 'lugar', lugar, 'tipo', tipo, 'dia', dia, 'nota', nota, 'criado', created_at) order by dia desc, created_at desc, id) from parte), '[]'::jsonb))
$$;

-- 4. A semana do dia escolhido, de segunda a domingo, e o último dia com atendimento antes dele.
create or replace function public.sefaz_semana(_dia date)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
  select jsonb_build_object(
    'dias', (select jsonb_agg(jsonb_build_object('dia', d.dia, 'n', (select count(*) from public.sefaz_services where service_date = d.dia)) order by d.dia) from (select date_trunc('week', _dia::timestamp)::date + i as dia from generate_series(0, 6) i) d),
    'anterior', (select max(service_date) from public.sefaz_services where service_date < _dia))
$$;

-- 5. O ano em meses, com o ano anterior ao lado e os meses que já têm a folha assinada.
create or replace function public.sefaz_ano(_ano integer)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with a as materialized (select service_date as dia, service_type as tipo, sefaz_producer_id as pessoa from public.sefaz_services where service_date >= make_date(_ano - 1, 1, 1) and service_date < make_date(_ano + 1, 1, 1)),
atual as (select * from a where dia >= make_date(_ano, 1, 1))
select jsonb_build_object(
  'total', (select count(*) from atual), 'pessoas', (select count(distinct pessoa) from atual),
  'tipos', coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) as n from atual group by 1) t), '{}'::jsonb),
  'meses', (select jsonb_agg(jsonb_build_object('mes', m, 'n', (select count(*) from atual where extract(month from dia) = m), 'antes', (select count(*) from a where dia < make_date(_ano, 1, 1) and extract(month from dia) = m),
      'folhas', (select count(*) from public.sefaz_comprovantes where mes = make_date(_ano, m, 1))) order by m) from generate_series(1, 12) m),
  'anos', coalesce((select jsonb_agg(ano order by ano desc) from (select distinct extract(year from service_date)::int as ano from public.sefaz_services) x), '[]'::jsonb))
$$;

-- 6. A ficha: os dados, o cadastro igual em Produtores e cada atendimento. O documento vai só com o final.
create or replace function public.sefaz_pessoa(_pessoa uuid, _limite integer default 20)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with p as materialized (select x.*, s.name as assentamento, regexp_replace(coalesce(x.cpf, ''), '\D', '', 'g') as numeros from public.sefaz_producers x left join public.settlements s on s.id = x.settlement_id where x.id = _pessoa),
a as materialized (select id, service_type as tipo, service_date as dia, nullif(btrim(notes), '') as nota, created_at from public.sefaz_services where sefaz_producer_id = _pessoa),
parte as (select * from a order by dia desc, created_at desc, id limit least(greatest(coalesce(_limite, 20), 1), 1000))
select jsonb_build_object('id', p.id, 'nome', btrim(p.name), 'telefone', nullif(btrim(p.phone), ''), 'assentamento', coalesce(p.assentamento, nullif(btrim(p.settlement), '')), 'localidade', nullif(btrim(p.location), ''),
  'documento', case when p.numeros = '' then null else jsonb_build_object('tipo', case when length(p.numeros) = 14 then 'CNPJ' else 'CPF' end, 'final', right(p.numeros, 2)) end,
  'produtor', case when length(p.numeros) in (11, 14) then (select r.id from public.admin_producer_cpfs() c join public.producers r on r.id = c.id where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = p.numeros order by r.id limit 1) end,
  'total', (select count(*) from a), 'tipos', coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) as n from a group by 1) t), '{}'::jsonb),
  'itens', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'tipo', tipo, 'dia', dia, 'nota', nota, 'criado', created_at) order by dia desc, created_at desc, id) from parte), '[]'::jsonb))
from p
$$;

-- 7. Registra. `_registro` vem do aparelho: enviar de novo não repete. Se a pessoa já tem o mesmo serviço no dia, avisa e só grava com `_mesmo_assim`.
create or replace function public.sefaz_registrar(_registro uuid, _pessoa uuid, _dia date, _tipo text, _quantas integer default 1, _nota text default null, _mesmo_assim boolean default false)
returns jsonb
language plpgsql security invoker set search_path to 'public' as $$
declare ids uuid[]; ja integer;
begin
  if not public.eh_escritorio() then raise exception 'SEFAZ: só o escritório registra atendimento.' using errcode = 'insufficient_privilege'; end if;
  if _registro is null or _dia is null then raise exception 'SEFAZ: informe o dia do atendimento.'; end if;
  if _quantas is null or _quantas not between 1 and 20 then raise exception 'SEFAZ: escolha de 1 a 20.'; end if;
  -- Um dia de folga para o aparelho em outro fuso.
  if _dia > (now() at time zone 'America/Cuiaba')::date + 1 then raise exception 'SEFAZ: este dia ainda não chegou.'; end if;
  -- Dois registros da mesma pessoa ao mesmo tempo: o segundo espera e enxerga o primeiro.
  perform 1 from public.sefaz_producers where id = _pessoa for update;
  if not found then raise exception 'SEFAZ: esta pessoa não existe mais. A lista foi atualizada.'; end if;
  ids := array(select md5(_registro::text || ':' || i)::uuid from generate_series(1, _quantas) i);
  if exists (select 1 from public.sefaz_services where id = any(ids)) then return jsonb_build_object('ids', to_jsonb(ids), 'ja', 0); end if;
  select count(*) into ja from public.sefaz_services where sefaz_producer_id = _pessoa and service_date = _dia and service_type = _tipo;
  if ja > 0 and _mesmo_assim is not true then return jsonb_build_object('ids', '[]'::jsonb, 'ja', ja); end if;
  insert into public.sefaz_services (id, sefaz_producer_id, service_type, service_date, notes) select i, _pessoa, _tipo, _dia, nullif(btrim(_nota), '') from unnest(ids) i;
  return jsonb_build_object('ids', to_jsonb(ids), 'ja', ja);
end $$;

do $$ declare f text; begin
  foreach f in array array['sefaz_combina(text,text,text,text)', 'sefaz_achar(text,date,integer)', 'sefaz_lista(date,date,text,integer)', 'sefaz_semana(date)', 'sefaz_ano(integer)', 'sefaz_pessoa(uuid,integer)', 'sefaz_registrar(uuid,uuid,date,text,integer,text,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
