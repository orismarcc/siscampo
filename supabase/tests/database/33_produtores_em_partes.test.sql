-- Produtores em partes: o banco busca e conta; ninguém vê mais do que já podia.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '33@teste.local'
  from (values ('adm', '33000000-0000-0000-0000-0000000000a1'::uuid), ('mot', '33000000-0000-0000-0000-0000000000c1')) v(q, id);
delete from public.user_roles where user_id in ('33000000-0000-0000-0000-0000000000a1', '33000000-0000-0000-0000-0000000000c1');
insert into public.user_roles (user_id, role, is_active) values ('33000000-0000-0000-0000-0000000000a1', 'admin', true), ('33000000-0000-0000-0000-0000000000c1', 'motorista', true);
insert into public.settlements (id, name) values ('33000000-0000-0000-0001-000000000001', 'PA Teste 33');
insert into public.producers (id, name, cpf, phone, settlement_id) values
  ('33000000-0000-0000-0003-000000000001', 'CÉLIA TRINTA', '52998224725', '(66) 93333-0001', '33000000-0000-0000-0001-000000000001'),
  ('33000000-0000-0000-0003-000000000002', 'ANA TRINTA', '11144477735', null, '33000000-0000-0000-0001-000000000001'),
  ('33000000-0000-0000-0003-000000000003', 'BENTO TRINTA', '39053344705', null, '33000000-0000-0000-0001-000000000001');
create function pg_temp.pag(_f jsonb, _lim int default 20, _pular int default 0) returns text language sql as $$
  select string_agg(right(x, 1), '' order by n) from jsonb_array_elements_text(public.produtores_pagina('{"assentamento":"33000000-0000-0000-0001-000000000001"}'::jsonb || _f, _lim, _pular)->'ids') with ordinality t(x, n) $$;

set local role anon;
select throws_ok($$ select public.produtores_pagina() $$, '42501', null, 'sem login não consulta');
reset role;
select set_config('request.jwt.claims', '{"sub":"33000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true); set local role authenticated;
select is((public.produtores_pagina()->>'total')::int, 0, 'motorista não vê produtor nenhum');
reset role;
select set_config('request.jwt.claims', '{"sub":"33000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.pag('{}'), '231', 'ordem alfabética');
select is(pg_temp.pag('{}', 2, 0), '23', 'primeira página');
select is(pg_temp.pag('{}', 2, 2), '1', 'segunda página');
select is(pg_temp.pag('{}', 2, 90), '1', 'página além do fim volta para a última');
select is(pg_temp.pag('{}', null), '231', 'sem limite: todos, para selecionar todos');
select is(pg_temp.pag('{"busca":"celia"}'), '1', 'busca ignora acento e maiúscula');
select is(pg_temp.pag('{"busca":"111.444"}'), '2', 'busca por CPF com pontos');
select is(pg_temp.pag('{"busca":"111444777"}'), '2', 'busca por CPF só com números');
select is(pg_temp.pag('{"busca":"%"}'), null, 'símbolo na busca não vira curinga');
reset role;
select * from finish();
rollback;
