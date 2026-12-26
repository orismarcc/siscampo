-- Virada do ano: o atendimento aberto não some da lista em 1º de janeiro.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) values ('34000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adm34@teste.local');
delete from public.user_roles where user_id = '34000000-0000-0000-0000-0000000000a1';
insert into public.user_roles (user_id, role, is_active) values ('34000000-0000-0000-0000-0000000000a1', 'admin', true);
insert into public.settlements (id, name) values ('34000000-0000-0000-0001-000000000001', 'PA Virada Teste');
insert into public.demand_types (id, name, category) values ('34000000-0000-0000-0002-000000000001', 'Gradagem 34', 'patrulha_mecanizada');
insert into public.producers (id, name, cpf, settlement_id) values ('34000000-0000-0000-0003-000000000001', 'Produtor Virada', '52998224725', '34000000-0000-0000-0001-000000000001');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, completed_at)
select ('34000000-0000-0000-0004-00000000000' || n)::uuid, '34000000-0000-0000-0003-000000000001', '34000000-0000-0000-0002-000000000001', '34000000-0000-0000-0001-000000000001', dia::date, st, fim::timestamptz
  from (values (1, '2034-08-10', 'pending', null), (2, '2034-08-11', 'proximo', null), (3, '2034-08-12', 'completed', '2034-09-01 12:00+00'),
               (4, '2034-12-20', 'completed', '2035-01-05 12:00+00'), (5, '2034-08-13', 'cancelled', null), (6, '2035-02-01', 'pending', null)) v(n, dia, st, fim);
create function pg_temp.fim(_aba text, _ano text) returns text language sql as $$
  select string_agg(right(x, 1), '' order by x) from jsonb_array_elements_text(public.atendimentos_pagina(_aba, jsonb_build_object('ano', _ano, 'assentamento', '34000000-0000-0000-0001-000000000001'))->'ids') x $$;
select set_config('request.jwt.claims', '{"sub":"34000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true); set local role authenticated;
select is(pg_temp.fim('active', '2034'), '12', 'no ano dele, o aberto aparece');
select is(pg_temp.fim('active', '2035'), '126', 'no ano seguinte, o aberto continua aparecendo');
select is(pg_temp.fim('active', '2033'), null, 'no ano anterior ao pedido, não aparece');
select is(pg_temp.fim('active', ''), '126', 'em todos os anos, aparece uma vez só');
select is(pg_temp.fim('archived', '2034'), '3', 'finalizado fica no ano da finalização');
select is(pg_temp.fim('archived', '2035'), '4', 'finalizado de um ano não passa para o outro');
select is(pg_temp.fim('cancelled', '2034'), '5', 'cancelado fica no ano dele');
select is(pg_temp.fim('cancelled', '2035'), null, 'cancelado não passa para o ano seguinte');
select is((public.atendimentos_pagina('active', '{"ano":"2035"}')->'abas'->>'active')::int, 3, 'o número da aba acompanha a lista');
reset role;
select * from finish();
rollback;
