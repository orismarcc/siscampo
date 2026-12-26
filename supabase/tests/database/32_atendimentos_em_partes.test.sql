-- Atendimentos em partes: o banco filtra, conta e ordena; ninguém vê mais do que já podia.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '32@teste.local'
  from (values ('adm', '32000000-0000-0000-0000-0000000000a1'::uuid), ('mot', '32000000-0000-0000-0000-0000000000c1')) v(q, id);
delete from public.user_roles where user_id in ('32000000-0000-0000-0000-0000000000a1', '32000000-0000-0000-0000-0000000000c1');
insert into public.user_roles (user_id, role, is_active) values ('32000000-0000-0000-0000-0000000000a1', 'admin', true), ('32000000-0000-0000-0000-0000000000c1', 'motorista', true);
insert into public.settlements (id, name) values ('32000000-0000-0000-0001-000000000001', 'PA 10 Teste'), ('32000000-0000-0000-0001-000000000002', 'PA 9 Teste');
insert into public.demand_types (id, name, category) values ('32000000-0000-0000-0002-000000000001', 'Gradagem 32', 'patrulha_mecanizada'), ('32000000-0000-0000-0002-000000000002', 'Entrega 32', 'entregas');
insert into public.producers (id, name, cpf, phone, settlement_id) values
  ('32000000-0000-0000-0003-000000000001', 'Zé Conceição Trinta', '52998224725', '(66) 93232-0001', '32000000-0000-0000-0001-000000000001'),
  ('32000000-0000-0000-0003-000000000002', 'Ana Trinta', '11144477735', null, '32000000-0000-0000-0001-000000000002');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, dam_issued, completed_at) values
  ('32000000-0000-0000-0004-000000000001', '32000000-0000-0000-0003-000000000001', '32000000-0000-0000-0002-000000000001', '32000000-0000-0000-0001-000000000001', '2032-03-10', 'pending', false, null),
  ('32000000-0000-0000-0004-000000000002', '32000000-0000-0000-0003-000000000002', '32000000-0000-0000-0002-000000000001', '32000000-0000-0000-0001-000000000002', '2032-03-11', 'pending', true, null),
  ('32000000-0000-0000-0004-000000000003', '32000000-0000-0000-0003-000000000002', '32000000-0000-0000-0002-000000000001', '32000000-0000-0000-0001-000000000002', '2032-03-12', 'proximo', false, null),
  ('32000000-0000-0000-0004-000000000004', '32000000-0000-0000-0003-000000000001', '32000000-0000-0000-0002-000000000001', '32000000-0000-0000-0001-000000000001', '2031-12-20', 'completed', false, '2032-01-05 12:00+00'),
  ('32000000-0000-0000-0004-000000000005', '32000000-0000-0000-0003-000000000001', '32000000-0000-0000-0002-000000000002', '32000000-0000-0000-0001-000000000001', '2032-03-10', 'pending', false, null);

create function pg_temp.pag(_aba text, _f jsonb, _ordem text default 'default', _lim int default 10, _pular int default 0) returns jsonb language sql as $$
  select public.atendimentos_pagina(_aba, '{"ano":"2032"}'::jsonb || _f, _ordem, _lim, _pular) $$;
create function pg_temp.fim(_r jsonb) returns text language sql as $$ select string_agg(right(x, 1), '' order by n) from jsonb_array_elements_text(_r->'ids') with ordinality t(x, n) $$;

set local role anon;
select throws_ok($$ select public.atendimentos_pagina('active') $$, '42501', null, 'sem login não consulta');
reset role;
select set_config('request.jwt.claims', '{"sub":"32000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true); set local role authenticated;
select is((pg_temp.pag('active', '{}')->>'total')::int, 0, 'motorista não vê atendimento nenhum');
reset role;
select set_config('request.jwt.claims', '{"sub":"32000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.fim(pg_temp.pag('active', '{}')), '321', 'ordem padrão: próximo, depois DAM emitida, depois data');
select is(pg_temp.pag('active', '{}')->'por_tipo', '{"32000000-0000-0000-0002-000000000001": 3}'::jsonb, 'entregas ficam fora da lista e dos cartões');
select is(pg_temp.fim(pg_temp.pag('archived', '{}')), '4', 'finalizado conta no ano da finalização');
select is(pg_temp.fim(pg_temp.pag('active', '{"busca":"ze conceicao"}')), '1', 'busca ignora acento e maiúscula');
select is(pg_temp.fim(pg_temp.pag('active', '{"busca":"111444"}')), '32', 'busca por CPF');
select is(pg_temp.fim(pg_temp.pag('active', '{"busca":"932320001"}')), '1', 'busca por telefone, só os números');
select is(pg_temp.fim(pg_temp.pag('active', '{"busca":"%"}')), null, 'símbolo na busca não vira curinga');
select is(pg_temp.fim(pg_temp.pag('active', '{}', 'settlement_asc')), '321', 'assentamento em ordem natural: PA 9 antes de PA 10');
select is(pg_temp.fim(pg_temp.pag('active', '{}', 'default', 2, 40)), '1', 'página além do fim volta para a última');
select is((pg_temp.pag('active', '{"status":"proximo"}')->>'total')::int, 1, 'filtro por situação exata');
select is(pg_temp.pag('active', '{"dam":"pending"}')->'ids', '["32000000-0000-0000-0004-000000000002"]'::jsonb, 'filtro de DAM pendente');
reset role;
select * from finish();
rollback;
