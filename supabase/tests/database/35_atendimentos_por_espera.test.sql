-- Atendimentos por espera: grupos, filtro por operador e ordem de quem pagou primeiro.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '35@teste.local'
  from (values ('adm', '35000000-0000-0000-0000-0000000000a1'::uuid), ('ativo', '35000000-0000-0000-0000-0000000000b1'), ('fora', '35000000-0000-0000-0000-0000000000b2'), ('mot', '35000000-0000-0000-0000-0000000000c1')) v(q, id);
insert into public.profiles (id, name, email) select id, split_part(email, '@', 1), email from auth.users where id::text like '35000000-%' on conflict (id) do nothing;
delete from public.user_roles where user_id::text like '35000000-%';
insert into public.user_roles (user_id, role, is_active) values ('35000000-0000-0000-0000-0000000000a1', 'admin', true), ('35000000-0000-0000-0000-0000000000b1', 'operator', true),
  ('35000000-0000-0000-0000-0000000000b2', 'operator', false), ('35000000-0000-0000-0000-0000000000c1', 'motorista', true);
insert into public.settlements (id, name) values ('35000000-0000-0000-0001-000000000001', 'PA Espera Teste');
insert into public.demand_types (id, name, category) values ('35000000-0000-0000-0002-000000000001', 'PC 35', 'patrulha_mecanizada'), ('35000000-0000-0000-0002-000000000002', 'Grade 35', 'patrulha_mecanizada');
insert into public.producers (id, name, cpf, settlement_id) values ('35000000-0000-0000-0003-000000000001', 'Produtor Espera', '52998224725', '35000000-0000-0000-0001-000000000001');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, dam_issued, dam_paid, dam_paid_at, comunicado_emitido, completed_at)
select ('35000000-0000-0000-0004-00000000000' || n)::uuid, '35000000-0000-0000-0003-000000000001', ('35000000-0000-0000-0002-00000000000' || t)::uuid, '35000000-0000-0000-0001-000000000001',
       dia::date, st, case o when 'a' then '35000000-0000-0000-0000-0000000000b1'::uuid when 'd' then '35000000-0000-0000-0000-0000000000b2'::uuid end, em, pg, case when pg then current_date - ha end, com, fim::timestamptz
  from (values (1, 1, '2035-03-01', 'pending',   null, true,  true,  10,   false, null),  -- pagou, sem operador
               (2, 1, '2035-03-05', 'proximo',   'd',  true,  true,  30,   false, null),  -- pagou, próximo de operador desativado: não está em fila nenhuma
               (3, 2, '2035-03-02', 'pending',   'a',  true,  true,  20,   false, null),  -- pagou, com operador
               (4, 1, '2035-03-03', 'proximo',   'a',  true,  true,  90,   false, null),  -- na fila
               (5, 1, '2035-03-04', 'in_progress','a', false, false, null, false, null),  -- na fila (em execução)
               (6, 1, '2035-03-06', 'pending',   'a',  true,  false, null, false, null),  -- falta pagar
               (7, 1, '2035-03-07', 'pending',   null, false, false, null, true,  null),  -- comunicado: falta pagar
               (8, 1, '2035-03-08', 'pending',   'd',  false, false, null, false, null),  -- sem DAM
               (9, 1, '2035-03-09', 'completed', 'd',  true,  true,  50,   false, '2035-04-01 12:00+00')) v(n, t, dia, st, o, em, pg, ha, com, fim);
create function pg_temp.pag(_aba text, _f jsonb, _ordem text default 'espera') returns jsonb language sql as $$
  select public.atendimentos_pagina(_aba, '{"ano":"2035","fuso":"UTC","assentamento":"35000000-0000-0000-0001-000000000001"}'::jsonb || _f, _ordem, 20, 0) $$;
create function pg_temp.fim(_r jsonb) returns text language sql as $$ select string_agg(right(x, 1), '' order by n) from jsonb_array_elements_text(_r->'ids') with ordinality t(x, n) $$;

select set_config('request.jwt.claims', '{"sub":"35000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.pag('active', '{}')->'grupos', '{"pagos":0,"fila":0,"falta_pagar":0,"sem_dam":0}'::jsonb, 'motorista não vê nem os números');
reset role;
select set_config('request.jwt.claims', '{"sub":"35000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.pag('active', '{}')->'grupos', '{"pagos":3,"fila":2,"falta_pagar":2,"sem_dam":1}'::jsonb, 'cada aberto cai em um grupo só');
select is((pg_temp.pag('active', '{}')->>'total')::int, 8, 'os grupos somam o total de abertos');
select is(pg_temp.fim(pg_temp.pag('active', '{"grupo":"pagos"}')), '231', 'quem pagou há mais tempo vem primeiro');
select is(pg_temp.fim(pg_temp.pag('active', '{"grupo":"fila"}')), '45', 'na fila: só com operador ativo');
select is(pg_temp.fim(pg_temp.pag('active', '{"grupo":"falta_pagar"}')), '67', 'falta pagar: DAM ou comunicado emitido');
select is(pg_temp.fim(pg_temp.pag('active', '{"grupo":"sem_dam"}')), '8', 'sem DAM');
select is(pg_temp.pag('active', '{"grupo":"pagos"}')->'grupos', '{"pagos":3,"fila":2,"falta_pagar":2,"sem_dam":1}'::jsonb, 'abrir um grupo não muda os números dos outros');
select is(pg_temp.pag('active', '{}')->'espera', '{"maior":30,"sem_operador":1,"desativado":1}'::jsonb, 'maior espera, sem operador e operador desativado');
select is(pg_temp.fim(pg_temp.pag('active', '{"operador":"35000000-0000-0000-0000-0000000000b1"}')), '4356', 'filtro por um operador');
select is(pg_temp.fim(pg_temp.pag('active', '{"operador":"sem"}')), '17', 'filtro sem operador');
select is(pg_temp.fim(pg_temp.pag('active', '{"operador":"desativado"}')), '28', 'filtro operador desativado');
select is(pg_temp.fim(pg_temp.pag('active', '{"operador":"nao-e-um-id"}')), null, 'operador inválido não dá erro nem mostra tudo');
select is(pg_temp.fim(pg_temp.pag('archived', '{"operador":"35000000-0000-0000-0000-0000000000b2"}')), '9', 'filtro por operador vale nos finalizados');
select is(pg_temp.pag('active', '{"tipo":"35000000-0000-0000-0002-000000000002"}')->'grupos', '{"pagos":1,"fila":0,"falta_pagar":0,"sem_dam":0}'::jsonb, 'os números dos grupos seguem o filtro de tipo');
select is(pg_temp.pag('active', '{"grupo":"pagos","operador":"sem"}')->>'total', '1', 'grupo e operador juntos');
select is(pg_temp.fim(public.atendimentos_pagina('active', '{"ano":"2035","assentamento":"35000000-0000-0000-0001-000000000001"}', 'default', 20, 0)), '42136578', 'a ordem padrão de antes continua igual');
select is(pg_temp.pag('active', '{"operador":"sem"}')->'fila_por_operador', '{"35000000-0000-0000-0000-0000000000b1":2}'::jsonb, 'fila de cada operador ativo não muda com o filtro');
select is(jsonb_typeof(pg_temp.pag('archived', '{}')->'espera'), 'object', 'nos finalizados a resposta tem o mesmo formato');
reset role;
select * from finish();
rollback;
