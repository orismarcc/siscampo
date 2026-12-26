-- Produtores em partes: o banco busca e conta; a tela recebe só a página aberta.
-- Roda com a permissão de quem chama. Mesma busca de Atendimentos: nome sem acento, telefone, CPF com ou sem pontos.
create or replace function public.produtores_pagina(_filtros jsonb default '{}', _limite integer default 20, _pular integer default 0)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with f as materialized (
  select coalesce(_filtros->>'busca', '') as busca,
         public.texto_busca(_filtros->>'busca') as busca_texto,
         regexp_replace(coalesce(_filtros->>'busca', ''), '[^0-9]', '', 'g') as busca_numeros,
         nullif(_filtros->>'assentamento', '')::uuid as assentamento,
         nullif(_filtros->>'gleba', '')::uuid as gleba
),
pelo_cpf as materialized (
  select c.id from public.admin_producer_cpfs() c, f
   where f.busca <> ''
     and (strpos(c.cpf, f.busca) > 0
       or (length(f.busca_numeros) >= 3 and strpos(regexp_replace(c.cpf, '[^0-9]', '', 'g'), f.busca_numeros) > 0))
),
lista as materialized (
  select p.id, row_number() over (order by p.name, p.id) as n
    from public.producers p, f
   where (f.assentamento is null or p.settlement_id = f.assentamento)
     and (f.gleba is null or p.gleba_id = f.gleba)
     and (f.busca = ''
       or strpos(public.texto_busca(p.name), f.busca_texto) > 0
       or (f.busca_numeros <> '' and strpos(regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g'), f.busca_numeros) > 0)
       or p.id in (select id from pelo_cpf))
),
total as (select count(*)::int as n from lista),
-- Página além do fim (ex.: depois de excluir) volta para a última.
recorte as (
  select case when _limite is null or t.n = 0 then 0 else least(greatest(_pular, 0), ((t.n - 1) / greatest(_limite, 1)) * greatest(_limite, 1)) end as pular from total t
)
select jsonb_build_object(
  'ids', coalesce((select jsonb_agg(l.id order by l.n) from lista l, recorte r where l.n > r.pular and (_limite is null or l.n <= r.pular + _limite)), '[]'),
  'total', (select n from total),
  'pular', (select pular from recorte)
)
$$;

revoke all on function public.produtores_pagina(jsonb, integer, integer) from public, anon;
grant execute on function public.produtores_pagina(jsonb, integer, integer) to authenticated, service_role;
