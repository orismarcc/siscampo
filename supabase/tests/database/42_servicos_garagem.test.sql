-- Serviços: foto de cada um, números do ano e quem pode ver e mexer (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text, ativo boolean);
insert into gente values ('pleno', '42000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor', true), ('coord', '42000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador', true),
  ('assist', '42000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo', true), ('op', '42000000-0000-0000-0000-0000000000b1', 'operator', null, true),
  ('livre', '42000000-0000-0000-0000-0000000000b2', 'operator', null, true), ('saiu', '42000000-0000-0000-0000-0000000000b3', 'operator', null, false);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '42@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '42@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, ativo from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.s(_n int) returns jsonb language sql as $$ select x from jsonb_array_elements(public.servicos_resumo()) x where x->>'id' = '42000000-0000-0000-0002-00000000000' || _n $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) values ('42000000-0000-0000-0001-000000000001', 'PA 42');
insert into public.demand_types (id, name, category, operation_type, description) values ('42000000-0000-0000-0002-000000000001', 'Grade 42', 'patrulha_mecanizada', 'grade', '  '),
  ('42000000-0000-0000-0002-000000000002', 'Mudas 42', 'entregas', null, 'Mudas de teste'), ('42000000-0000-0000-0002-000000000003', 'Furador 42', 'implementos_equipamentos', null, null), ('42000000-0000-0000-0002-000000000004', 'Marcado 42', null, null, null);
insert into public.producers (id, name, cpf, settlement_id) values ('42000000-0000-0000-0003-000000000001', 'Ana 42', '52998224725', '42000000-0000-0000-0001-000000000001');
insert into public.producer_demands (producer_id, demand_type_id) values ('42000000-0000-0000-0003-000000000001', '42000000-0000-0000-0002-000000000004');
insert into public.operator_demand_types (operator_id, demand_type_id) select id, '42000000-0000-0000-0002-000000000001' from gente where q in ('op', 'saiu');
-- O ano é o daqui (Cuiabá): 1º de janeiro às 2h em Londres ainda é o ano anterior.
insert into public.services (producer_id, demand_type_id, settlement_id, scheduled_date, status, completed_at, worked_hours)
select '42000000-0000-0000-0003-000000000001', '42000000-0000-0000-0002-000000000001', '42000000-0000-0000-0001-000000000001', current_date, st, fim, h
  from (values ('completed', now(), 2.0), ('completed', now(), 5.0), ('completed', now(), null),
               ('completed', (date_trunc('year', now() at time zone 'America/Cuiaba') + interval '-2 hours') at time zone 'America/Cuiaba', 90.0),
               ('pending', null, null), ('pending', null, null), ('in_progress', null, null), ('cancelled', null, null)) v(st, fim, h);
insert into public.deliveries (producer_id, demand_type_id, settlement_id, quantity, status, completed_at)
values ('42000000-0000-0000-0003-000000000001', '42000000-0000-0000-0002-000000000002', '42000000-0000-0000-0001-000000000001', 5, 'completed', now()),
       ('42000000-0000-0000-0003-000000000001', '42000000-0000-0000-0002-000000000002', '42000000-0000-0000-0001-000000000001', 5, 'pending', null);

select ok(not has_function_privilege('anon', 'public.servicos_resumo(text)', 'execute'), 'sem login não chama o resumo');
select is((select public from storage.buckets where id = 'servico-fotos'), false, 'pasta das fotos é privada');
select is((select file_size_limit from storage.buckets where id = 'servico-fotos'), 5242880::bigint, 'até 5 MB por foto');

select pg_temp.sou('pleno'); set local role authenticated;
select is(pg_temp.s(1)->>'feitos', '3', 'finalizados do ano, no horário daqui');
select is(pg_temp.s(1)->>'esperando', '2', 'esperando, sem cancelado nem em execução');
select is(pg_temp.s(1)->>'execucao', '1', 'em execução à parte');
select is(pg_temp.s(1)->>'horas', '3.5', 'média só de quem tem horas, e só do ano');
select is(pg_temp.s(1)->'operadores' @> '["Pessoa op", "Pessoa livre"]'::jsonb, true, 'operador marcado e operador sem restrição');
select is(pg_temp.s(1)->'operadores' ? 'Pessoa saiu', false, 'desativado não aparece');
select is(pg_temp.s(3)->'operadores' ? 'Pessoa op', false, 'operador restrito não faz os outros serviços');
select is(pg_temp.s(3)->'operadores' ? 'Pessoa livre', true, 'o sem restrição faz');
select is(pg_temp.s(1)->>'descricao', null, 'descrição só com espaços conta como vazia');
select is(pg_temp.s(2)->>'feitos', '1', 'entrega concluída conta nas entregas');
select is(pg_temp.s(2)->>'esperando', '1', 'entrega marcada espera');
select is(pg_temp.s(3)->>'feitos', '0', 'serviço sem uso aparece com zero');
select is(pg_temp.s(3)->>'em_uso', 'false', 'e pode ser excluído');
select is(pg_temp.s(1)->>'em_uso', 'true', 'com atendimento, não');
select is(pg_temp.s(2)->>'em_uso', 'true', 'com entrega, não');
select is(pg_temp.s(4)->>'em_uso', 'true', 'marcado em um produtor, não');
select is(pg_temp.s(1)->>'foto', null, 'começa sem foto');
select throws_ok($$delete from public.demand_types where id = '42000000-0000-0000-0002-000000000001'$$, '23503', null, 'o banco também recusa excluir');
select throws_ok($$update public.demand_types set foto_path = 'outra-pasta/x.jpg' where id = '42000000-0000-0000-0002-000000000001'$$, '23514', null, 'a foto só pode vir da pasta do serviço');
select lives_ok($$update public.demand_types set foto_path = id || '/x.jpg' where id = '42000000-0000-0000-0002-000000000001'$$, 'guarda o caminho da foto');
select is(pg_temp.s(1)->>'foto', '42000000-0000-0000-0002-000000000001/x.jpg', 'e a tela recebe');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('servico-fotos', '42000000-0000-0000-0002-000000000001/x.jpg')$$, 'escritório envia a foto');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('servico-fotos', 'solta.jpg')$$, '42501', null, 'fora da pasta de um serviço, não');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('servico-fotos', '42000000-0000-0000-0002-0000000000ff/x.jpg')$$, '42501', null, 'nem em um serviço que não existe');
select is((select count(*) from storage.objects where bucket_id = 'servico-fotos'), 1::bigint, 'e vê a foto');

reset role; select pg_temp.sou('coord'); set local role authenticated;
select is(pg_temp.s(1)->>'feitos', '3', 'Coordenador vê os números');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('servico-fotos', '42000000-0000-0000-0002-000000000002/y.jpg')$$, 'Coordenador envia foto');

reset role; select pg_temp.sou('assist'); set local role authenticated;
select is(public.servicos_resumo(), '[]'::jsonb, 'Assistente de Campo não recebe os números');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('servico-fotos', '42000000-0000-0000-0002-000000000001/z.jpg')$$, '42501', null, 'nem envia foto');
select is((select count(*) from storage.objects where bucket_id = 'servico-fotos'), 0::bigint, 'nem vê as fotos');

reset role; select pg_temp.sou('op'); set local role authenticated;
select is(public.servicos_resumo(), '[]'::jsonb, 'operador não recebe os números');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('servico-fotos', '42000000-0000-0000-0002-000000000001/w.jpg')$$, '42501', null, 'nem envia foto');
select isnt((select count(*) from public.demand_types where id = '42000000-0000-0000-0002-000000000001'), 0::bigint, 'mas continua vendo a lista de serviços');

reset role;
select ok((select qual like '%eh_admin_pleno%' from pg_policies where schemaname = 'storage' and policyname = 'servico_fotos_excluir'), 'só admin pleno exclui arquivo de foto');
select is((select count(*) from pg_policies where schemaname = 'storage' and policyname like 'servico_fotos%' and cmd = 'UPDATE'), 0::bigint, 'ninguém altera um arquivo já enviado');
select * from finish();
rollback;
