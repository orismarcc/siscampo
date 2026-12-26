-- Painel: finalizados por mês, o que pede atenção, campo e onde esperam a máquina.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '36@teste.local'
  from (values ('adm', '36000000-0000-0000-0000-0000000000a1'::uuid), ('faz', '36000000-0000-0000-0000-0000000000b1'), ('fora', '36000000-0000-0000-0000-0000000000b2'),
               ('outro', '36000000-0000-0000-0000-0000000000b3'), ('mot', '36000000-0000-0000-0000-0000000000c1')) v(q, id);
insert into public.profiles (id, name, email) select id, split_part(email, '@', 1), email from auth.users where id::text like '36000000-%' on conflict (id) do nothing;
update public.profiles set name = case right(id::text, 2) when 'b1' then 'Faz PC' when 'b2' then 'Desativado' when 'b3' then 'Faz Grade' else name end where id::text like '36000000-%';
delete from public.user_roles where user_id::text like '36000000-%';
insert into public.user_roles (user_id, role, is_active) values ('36000000-0000-0000-0000-0000000000a1', 'admin', true), ('36000000-0000-0000-0000-0000000000b1', 'operator', true),
  ('36000000-0000-0000-0000-0000000000b2', 'operator', false), ('36000000-0000-0000-0000-0000000000b3', 'operator', true), ('36000000-0000-0000-0000-0000000000c1', 'motorista', true);
insert into public.settlements (id, name) values ('36000000-0000-0000-0001-000000000001', 'PA Um 36'), ('36000000-0000-0000-0001-000000000002', 'PA Dois 36');
insert into public.demand_types (id, name, category) values ('36000000-0000-0000-0002-000000000001', 'PC 36', 'patrulha_mecanizada'), ('36000000-0000-0000-0002-000000000002', 'Grade 36', 'patrulha_mecanizada'),
  ('36000000-0000-0000-0002-000000000003', 'Visita 36', 'assistencia_tecnica');
insert into public.operator_demand_types (operator_id, demand_type_id) values ('36000000-0000-0000-0000-0000000000b1', '36000000-0000-0000-0002-000000000001'), ('36000000-0000-0000-0000-0000000000b3', '36000000-0000-0000-0002-000000000002');
-- No PA Um os dois atendem, mas só há PC esperando. No PA Dois só o desativado atende.
insert into public.operator_settlements (operator_id, settlement_id) values ('36000000-0000-0000-0000-0000000000b1', '36000000-0000-0000-0001-000000000001'),
  ('36000000-0000-0000-0000-0000000000b3', '36000000-0000-0000-0001-000000000001'), ('36000000-0000-0000-0000-0000000000b2', '36000000-0000-0000-0001-000000000002');
insert into public.producers (id, name, cpf, settlement_id) values ('36000000-0000-0000-0003-000000000001', 'Produtor Painel', '52998224725', '36000000-0000-0000-0001-000000000001');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, dam_issued, dam_paid, dam_paid_at, appointment_date, completed_at, position)
select ('36000000-0000-0000-0004-0000000000' || lpad(n::text, 2, '0'))::uuid, '36000000-0000-0000-0003-000000000001', ('36000000-0000-0000-0002-00000000000' || t)::uuid, ('36000000-0000-0000-0001-00000000000' || l)::uuid,
       '2035-01-10', st, case o when 'a' then '36000000-0000-0000-0000-0000000000b1'::uuid when 'd' then '36000000-0000-0000-0000-0000000000b2'::uuid end, pg, pg,
       case when pg then (now() at time zone 'UTC')::date - ha end, case when marc is not null then (now() at time zone 'UTC')::date + marc end, fim::timestamptz, pos
  from (values (1, 1, 1, 'pending',     null, true,  10,   null, null, null),                     -- pagou, sem operador
               (2, 1, 1, 'proximo',     'd',  true,  30,   null, null, null),                     -- próximo de desativado: espera
               (3, 1, 2, 'pending',     'a',  true,  20,   -5,   null, null),                     -- pagou, com operador; data passada, mas é máquina
               (4, 1, 1, 'proximo',     'a',  true,  90,   null, null, 2),                        -- na fila
               (5, 1, 1, 'in_progress', 'a',  false, null, null, null, null),                     -- em execução
               (6, 3, 1, 'pending',     null, false, null, -3,   null, null),                     -- visita atrasada
               (7, 3, 1, 'pending',     null, false, null, 0,    null, null),                     -- visita de hoje: não atrasou
               (8, 3, 1, 'completed',   null, false, null, -9,   '2035-03-10 12:00+00', null),    -- visita feita
               (9, 1, 1, 'completed',   'a',  true,  50,   null, '2035-04-01 02:00+00', null),    -- 31/03 às 22h em Cuiabá
               (10, 1, 1, 'completed',  'd',  true,  50,   null, '2034-12-31 12:00+00', null),    -- outro ano
               (11, 1, 1, 'cancelled',  null, true,  70,   null, null, null),                     -- cancelado não conta
               (12, 1, 1, 'proximo',    'a',  true,  90,   null, null, 1)) v(n, t, l, st, o, pg, ha, marc, fim, pos);
insert into public.machinery (id, name, patrimony_number) values ('36000000-0000-0000-0005-000000000001', 'Escavadeira 36', 'P-36');
insert into public.machinery_maintenance (machinery_id, description, started_at, ended_at) values ('36000000-0000-0000-0005-000000000001', 'Troca de mangueira', now() - interval '2 days', null),
  ('36000000-0000-0000-0005-000000000001', 'Revisão feita', now() - interval '9 days', now() - interval '8 days');
create function pg_temp.lugar(_n int) returns jsonb language sql as $$ select x from jsonb_array_elements(public.painel_resumo(2035, 'UTC')->'lugares') x where x->>'id' = '36000000-0000-0000-0001-00000000000' || _n $$;
create function pg_temp.campo() returns text language sql as $$ select string_agg(right(x, 2), ',' order by n) from jsonb_array_elements_text(public.painel_resumo(2035, 'UTC')->'campo') with ordinality t(x, n) where x like '36000000-%' $$;

select ok(not has_function_privilege('anon', 'public.painel_resumo(integer, text)', 'execute'), 'sem login não chama');
select set_config('request.jwt.claims', '{"sub":"36000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true); set local role authenticated;
select is(public.painel_resumo(2035, 'UTC')->'meses', '[0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb, 'motorista não vê os finalizados');
select is(public.painel_resumo(2035, 'UTC')->'espera'->>'total', '0', 'motorista não vê quem espera');
select is(public.painel_resumo(2035, 'UTC')->'lugares', '[]'::jsonb, 'motorista não vê os lugares');
select is(public.painel_resumo(2035, 'UTC')->'campo', '[]'::jsonb, 'motorista não vê quem está no campo');
reset role;
select set_config('request.jwt.claims', '{"sub":"36000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
select is(public.painel_resumo(2035, 'UTC')->'meses', '[0,0,1,1,0,0,0,0,0,0,0,0]'::jsonb, 'finalizados por mês, sem cancelado e sem outro ano');
select is(public.painel_resumo(2035, 'America/Cuiaba')->'meses', '[0,0,2,0,0,0,0,0,0,0,0,0]'::jsonb, 'finalizado à noite fica no mês certo daqui');
select is(public.painel_resumo(2034, 'UTC')->'meses'->>11, '1', 'outro ano, quando pedido');
select ok(public.painel_resumo(2035, 'UTC')->'anos' @> '[2035, 2034]', 'anos que têm finalizados');
select is((public.painel_resumo(null, 'UTC')->>'ano')::int, extract(year from now() at time zone 'UTC')::int, 'sem ano, vale o atual');
select is((public.painel_resumo(2035, 'UTC')->'visitas'->>'total')::int, (select count(*)::int from public.services s join public.demand_types d on d.id = s.demand_type_id where d.category = 'assistencia_tecnica' and s.status in ('pending', 'proximo', 'in_progress') and s.appointment_date < (now() at time zone 'UTC')::date), 'visita atrasada: só assistência técnica');
select ok((public.painel_resumo(2035, 'UTC')->'visitas'->>'total')::int >= 1, 'a visita atrasada aparece');
select is(public.painel_resumo(2035, 'UTC')->'espera'->>'total', public.atendimentos_pagina('active', '{"fuso":"UTC"}', 'espera', 1, 0)->'grupos'->>'pagos', 'mesmo número da tela de Atendimentos');
select is((public.painel_resumo(2035, 'UTC')->'espera'->>'maior')::int, (public.atendimentos_pagina('active', '{"fuso":"UTC"}', 'espera', 1, 0)->'espera'->>'maior')::int, 'mesma maior espera de Atendimentos');
select is((public.painel_resumo(2035, 'UTC')->'espera'->>'sem_quem_atenda')::int, (select (e->>'sem_operador')::int + (e->>'desativado')::int from (select public.atendimentos_pagina('active', '{"fuso":"UTC"}', 'espera', 1, 0)->'espera' e) x), 'mesmo número de sem operador e desativado');
select is((select sum((x->>'total')::int)::int from jsonb_array_elements(public.painel_resumo(2035, 'UTC')->'lugares') x), (public.painel_resumo(2035, 'UTC')->'espera'->>'total')::int, 'os lugares somam o total');
select is(pg_temp.lugar(1) - 'id', '{"nome":"PA Um 36","total":2,"maior":30,"operadores":["Faz PC"]}'::jsonb, 'quem atende: só quem faz o serviço que espera lá');
select is(pg_temp.lugar(2) - 'id', '{"nome":"PA Dois 36","total":1,"maior":20,"operadores":[]}'::jsonb, 'operador desativado não conta como quem atende');
select is(pg_temp.campo(), '05,12,04', 'em execução primeiro; próximos na ordem da fila; sem os de desativado');
select ok(public.painel_resumo(2035, 'UTC')->'manutencoes' @> '[{"maquina":"Escavadeira 36","descricao":"Troca de mangueira"}]', 'máquina em manutenção aparece');
select ok(not public.painel_resumo(2035, 'UTC')->'manutencoes' @> '[{"descricao":"Revisão feita"}]', 'manutenção terminada não aparece');
reset role;
select * from finish();
rollback;
