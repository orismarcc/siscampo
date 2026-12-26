-- Análises: finalizados do ano e do anterior, entregas, quem fez e o filtro por mês de Atendimentos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '38@teste.local'
  from (values ('adm', '38000000-0000-0000-0000-0000000000a1'::uuid), ('ope', '38000000-0000-0000-0000-0000000000b1'), ('mot', '38000000-0000-0000-0000-0000000000c1')) v(q, id);
insert into public.profiles (id, name, email) select id, split_part(email, '@', 1), email from auth.users where id::text like '38000000-%' on conflict (id) do nothing;
update public.profiles set name = 'Opera 38' where id = '38000000-0000-0000-0000-0000000000b1';
delete from public.user_roles where user_id::text like '38000000-%';
insert into public.user_roles (user_id, role, is_active) values ('38000000-0000-0000-0000-0000000000a1', 'admin', true), ('38000000-0000-0000-0000-0000000000b1', 'operator', true), ('38000000-0000-0000-0000-0000000000c1', 'motorista', true);
insert into public.settlements (id, name) values ('38000000-0000-0000-0001-000000000001', 'PA Um 38'), ('38000000-0000-0000-0001-000000000002', 'PA Dois 38');
insert into public.responsible_technicians (id, name) values ('38000000-0000-0000-0006-000000000001', 'Tecnica 38');
insert into public.demand_types (id, name, category) values ('38000000-0000-0000-0002-000000000001', 'PC 38', 'patrulha_mecanizada'), ('38000000-0000-0000-0002-000000000002', 'Calcario 38', 'calcario'),
  ('38000000-0000-0000-0002-000000000003', 'Visita 38', 'assistencia_tecnica'), ('38000000-0000-0000-0002-000000000004', 'Mudas 38', 'entregas');
insert into public.producers (id, name, cpf, settlement_id) values ('38000000-0000-0000-0003-000000000001', 'Produtor Um 38', '52998224725', '38000000-0000-0000-0001-000000000001'),
  ('38000000-0000-0000-0003-000000000002', 'Produtor Dois 38', '11144477735', '38000000-0000-0000-0001-000000000001');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, responsible_technician_id, completed_at, worked_hours, worked_area, fuel_liters, limestone_quantity)
select ('38000000-0000-0000-0004-0000000000' || lpad(n::text, 2, '0'))::uuid, ('38000000-0000-0000-0003-00000000000' || p)::uuid, ('38000000-0000-0000-0002-00000000000' || t)::uuid, ('38000000-0000-0000-0001-00000000000' || l)::uuid,
       '2045-01-10', st, case when o then '38000000-0000-0000-0000-0000000000b1'::uuid end, case when t = 3 then '38000000-0000-0000-0006-000000000001'::uuid end, fim::timestamptz, h, ha, lt, tn
  from (values (1, 1, 1, 1, 'completed', true,  '2045-04-01 02:00+00', 5, 1, 60, 99),         -- 31/03 às 22h em Cuiabá; tonelada só vale no calcário
               (2, 1, 1, 1, 'completed', true,  '2045-04-10 12:00+00', 3, null, 40, null),    -- mesmo produtor
               (3, 2, 2, 2, 'completed', true,  '2045-04-11 12:00+00', null, null, null, 12),
               (4, 2, 3, 1, 'completed', false, '2045-05-02 12:00+00', null, null, null, null), -- visita: quem fez é a técnica
               (5, 1, 1, 1, 'completed', true,  '2044-04-10 12:00+00', 2, null, 20, null),    -- ano anterior
               (6, 1, 1, 1, 'completed', true,  '2043-04-10 12:00+00', 2, null, 20, null),    -- dois anos antes
               (7, 1, 1, 1, 'cancelled', true,  null, 9, null, 90, null),
               (8, 1, 1, 1, 'pending',   null,  null, null, null, null, null)) v(n, p, t, l, st, o, fim, h, ha, lt, tn);
insert into public.delivery_lots (id, name, demand_type_id, initial_quantity) values ('38000000-0000-0000-0007-000000000001', 'Lote A 38', '38000000-0000-0000-0002-000000000004', 1000), ('38000000-0000-0000-0007-000000000002', 'Lote B 38', '38000000-0000-0000-0002-000000000004', 1000);
insert into public.deliveries (id, producer_id, demand_type_id, settlement_id, quantity, status, completed_at) values
  ('38000000-0000-0000-0008-000000000001', '38000000-0000-0000-0003-000000000001', '38000000-0000-0000-0002-000000000004', '38000000-0000-0000-0001-000000000001', 500, 'completed', '2045-06-05 12:00+00'),
  ('38000000-0000-0000-0008-000000000002', '38000000-0000-0000-0003-000000000001', '38000000-0000-0000-0002-000000000004', '38000000-0000-0000-0001-000000000001', 7, 'completed', '2045-06-06 12:00+00'),
  ('38000000-0000-0000-0008-000000000003', '38000000-0000-0000-0003-000000000002', '38000000-0000-0000-0002-000000000004', '38000000-0000-0000-0001-000000000001', 7, 'pending', null);
insert into public.delivery_items (delivery_id, lot_id, quantity) values ('38000000-0000-0000-0008-000000000001', '38000000-0000-0000-0007-000000000001', 20), ('38000000-0000-0000-0008-000000000001', '38000000-0000-0000-0007-000000000002', 30);
create function pg_temp.a(_ano int default 2045, _fuso text default 'UTC') returns jsonb language sql as $$ select public.analises(_ano, _fuso) $$;
create function pg_temp.soma(_j jsonb, _i int) returns numeric language sql as $$ select sum((x->>_i)::numeric) from jsonb_array_elements(_j) x $$;

select ok(not has_function_privilege('anon', 'public.analises(integer, text)', 'execute'), 'sem login não chama');
select set_config('request.jwt.claims', '{"sub":"38000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.a() - 'ano', '{"anos":[],"quem":[],"tipos":[],"lugares":[],"entregas":[],"servicos":[],"cadastrados":[],"manutencoes":[]}'::jsonb, 'operador não vê nada');
reset role;
select set_config('request.jwt.claims', '{"sub":"38000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.a() - 'ano', '{"anos":[],"quem":[],"tipos":[],"lugares":[],"entregas":[],"servicos":[],"cadastrados":[],"manutencoes":[]}'::jsonb, 'motorista não vê nada');
reset role;
select set_config('request.jwt.claims', '{"sub":"38000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
select is(jsonb_array_length(pg_temp.a()->'servicos'), 5, 'só finalizados, do ano e do anterior');
select is((select count(*)::int from jsonb_array_elements(pg_temp.a()->'servicos') x where x->>0 = '2045'), 4, 'quatro no ano');
select is(pg_temp.a()->'servicos'->1->>1, '4', 'mês no horário pedido');
select is(pg_temp.a(2045, 'America/Cuiaba')->'servicos'->1->>1, '3', 'finalizado à noite fica no mês certo daqui');
select is((select count(distinct x->>6)::int from jsonb_array_elements(pg_temp.a()->'servicos') x where x->>0 = '2045'), 2, 'produtor repetido conta uma vez');
select is(pg_temp.soma(pg_temp.a()->'servicos', 7), 10::numeric, 'horas');
select is(pg_temp.soma(pg_temp.a()->'servicos', 9), 120::numeric, 'litros, sem o cancelado');
select is(pg_temp.soma(pg_temp.a()->'servicos', 10), 12::numeric, 'toneladas só do calcário');
select is((select a->'quem'->((x->>5)::int)->>'nome' from pg_temp.a() a, jsonb_array_elements(a->'servicos') x where x->>1 = '5'), 'Tecnica 38', 'na visita, quem fez é o técnico');
select is((select string_agg(a->'lugares'->((x->>3)::int)->>'nome', ',') from pg_temp.a() a, jsonb_array_elements(a->'servicos') x where (x->>10)::numeric = 12), 'PA Dois 38', 'cada número aponta para o nome certo');
select is((select string_agg(a->'tipos'->((x->>4)::int)->>'nome', ',') from pg_temp.a() a, jsonb_array_elements(a->'servicos') x where (x->>10)::numeric = 12), 'Calcario 38', 'e para o serviço certo');
select is(pg_temp.soma(pg_temp.a()->'entregas', 7), 57::numeric, 'com itens, soma os itens; sem itens, a quantidade da entrega');
select is((select count(distinct x->>5)::int from jsonb_array_elements(pg_temp.a()->'entregas') x), 2, 'entrega com dois itens é uma entrega só; pendente não entra');
select is(jsonb_array_length(pg_temp.a(2043)->'servicos'), 1, 'outro ano, quando pedido');
select ok(jsonb_array_length(pg_temp.a(null)->'servicos') >= 6, 'sem ano, vêm todos');
select ok(pg_temp.a()->'anos' @> '[2045, 2044, 2043]', 'todos os anos com finalizados');
select ok(pg_temp.a()::text not like '%Produtor%', 'não leva nome de produtor');
select is((public.atendimentos_pagina('archived', '{"ano":"2045","mes":"4","fuso":"UTC"}')->>'total')::int, 3, 'Atendimentos: só os finalizados daquele mês');
select is((public.atendimentos_pagina('archived', '{"ano":"2045","fuso":"UTC"}')->>'total')::int, 4, 'Atendimentos: sem o mês, o ano todo');
select is((public.atendimentos_pagina('archived', '{"ano":"2045","operador":"38000000-0000-0000-0006-000000000001","fuso":"UTC"}')->>'total')::int, 1, 'Atendimentos: visitas de um técnico');
select is((public.atendimentos_pagina('archived', '{"ano":"2045","operador":"ninguem","fuso":"UTC"}')->>'total')::int, 0, 'Atendimentos: visita com técnico não é "ninguém"');
reset role;

-- Cinco anos de movimento inventado: a tela continua leve.
set local session_replication_role = replica;
insert into public.services (producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, completed_at, created_at, worked_hours, fuel_liters)
select '38000000-0000-0000-0003-000000000001', '38000000-0000-0000-0002-000000000001', '38000000-0000-0000-0001-000000000001', d::date, 'completed', '38000000-0000-0000-0000-0000000000b1', d, d, 4, 50
  from (select '2050-01-01 12:00+00'::timestamptz + n * interval '4 hours' as d from generate_series(1, 10900) n) x;
set local session_replication_role = origin;
analyze public.services;
create temp table volume as select clock_timestamp() as antes, null::int as n, null::timestamptz as depois;
grant select, update on volume to authenticated;
select set_config('request.jwt.claims', '{"sub":"38000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
update volume set antes = clock_timestamp(); update volume set n = jsonb_array_length(pg_temp.a(2054)->'servicos'); update volume set depois = clock_timestamp();
select ok((select n between 4300 and 4400 from volume), 'com cinco anos guardados, vêm só dois');
select ok((select depois - antes < interval '3 seconds' from volume), 'e em menos de três segundos');
reset role;
select * from finish();
rollback;
