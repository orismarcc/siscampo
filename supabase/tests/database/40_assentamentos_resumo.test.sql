-- Assentamentos: números de cada lugar, quem falta atender e quem pode ver (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text, ativo boolean);
insert into gente values ('pleno', '40000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor', true), ('assist', '40000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo', true),
  ('op', '40000000-0000-0000-0000-0000000000b1', 'operator', null, true), ('saiu', '40000000-0000-0000-0000-0000000000b2', 'operator', null, false), ('mot', '40000000-0000-0000-0000-0000000000c1', 'motorista', 'Motorista', true);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '40@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '40@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, ativo from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.do_lugar(_n int) returns jsonb language sql as $$ select x from jsonb_array_elements(public.assentamentos_resumo()) x where x->>'id' = '40000000-0000-0000-0001-00000000000' || _n $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) select ('40000000-0000-0000-0001-00000000000' || n)::uuid, 'PA ' || n || ' 40' from generate_series(1, 3) n;
insert into public.glebas (name, settlement_id) values ('GLEBA B 40', '40000000-0000-0000-0001-000000000001'), ('GLEBA A 40', '40000000-0000-0000-0001-000000000001');
insert into public.demand_types (id, name, category) values ('40000000-0000-0000-0002-000000000001', 'Grade 40', 'patrulha_mecanizada'), ('40000000-0000-0000-0002-000000000002', 'Calcário 40', 'calcario');
insert into public.producers (id, name, cpf, settlement_id) select ('40000000-0000-0000-0003-00000000000' || n)::uuid, nome || ' 40', cpf, ('40000000-0000-0000-0001-00000000000' || l)::uuid
  from (values (1, 'Ana', '52998224725', 1), (2, 'Bia', '11144477735', 1), (3, 'Caio', '12345678909', 1), (4, 'Davi', '98765432100', 1), (5, 'Eva', '39053344705', 2)) v(n, nome, cpf, l);
insert into public.operator_settlements (operator_id, settlement_id) select id, '40000000-0000-0000-0001-000000000001' from gente where q in ('op', 'saiu');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, completed_at)
select ('40000000-0000-0000-0004-00000000000' || n)::uuid, ('40000000-0000-0000-0003-00000000000' || p)::uuid, ('40000000-0000-0000-0002-00000000000' || t)::uuid, ('40000000-0000-0000-0001-00000000000' || l)::uuid, dia::date, st,
       case when st = 'in_progress' then '40000000-0000-0000-0000-0000000000b1'::uuid end, fim::timestamptz
  from (values (1, 1, 1, 1, '2045-01-05', 'completed', '2045-04-02 02:00+00'), (2, 1, 1, 1, '2045-01-06', 'completed', '2045-03-01 15:00+00'), (3, 1, 2, 1, '2045-01-07', 'completed', '2045-02-01 15:00+00'),
               (4, 2, 1, 1, '2045-03-10', 'pending', null), (5, 2, 2, 1, '2045-02-10', 'pending', null), (6, 3, 1, 1, '2045-01-01', 'cancelled', null), (7, 5, 1, 2, '2045-01-09', 'in_progress', null)) v(n, p, t, l, dia, st, fim);
insert into public.deliveries (producer_id, demand_type_id, settlement_id, quantity, status, completed_at)
values ('40000000-0000-0000-0003-000000000003', '40000000-0000-0000-0002-000000000002', '40000000-0000-0000-0001-000000000001', 5, 'completed', now()),
       ('40000000-0000-0000-0003-000000000004', '40000000-0000-0000-0002-000000000002', '40000000-0000-0000-0001-000000000001', 5, 'pending', null);

select ok(not has_function_privilege('anon', 'public.assentamentos_resumo(text)', 'execute'), 'sem login não chama o resumo');
select ok(not has_function_privilege('anon', 'public.assentamento_faltam(uuid, integer, integer)', 'execute'), 'nem a lista de quem falta');

select pg_temp.sou('pleno'); set local role authenticated;
select is(pg_temp.do_lugar(1)->>'produtores', '4', 'produtores do lugar');
select is(pg_temp.do_lugar(1)->>'atendidos', '1', 'três serviços do mesmo produtor contam uma pessoa');
select is(pg_temp.do_lugar(1)->>'so_entrega', '1', 'quem só recebeu entrega vai à parte');
select is(pg_temp.do_lugar(1)->>'feitos', '3', 'serviços finalizados');
select is(pg_temp.do_lugar(1)->>'patrulha', '2', 'da patrulha mecanizada');
select is(pg_temp.do_lugar(1)->>'esperando', '2', 'esperando, sem o cancelado');
select is(pg_temp.do_lugar(1)->>'desde', '2045-02-10', 'o pedido mais antigo que ainda espera');
select is(pg_temp.do_lugar(1)->>'ultimo', '2045-04-01', 'finalizado à noite conta no dia daqui');
select is(pg_temp.do_lugar(1)->>'entregas', '1', 'só a entrega concluída');
select is(pg_temp.do_lugar(1)->'glebas', '["GLEBA A 40", "GLEBA B 40"]'::jsonb, 'glebas em ordem');
select is(pg_temp.do_lugar(1)->'operadores', '["Pessoa op"]'::jsonb, 'operador desativado não atende ninguém');
select is(pg_temp.do_lugar(1)->'tipos'->0, '{"nome": "Grade 40", "feitos": 2, "esperando": 1}'::jsonb, 'o serviço mais feito vem primeiro');
select is(pg_temp.do_lugar(2)->>'execucao', '1', 'em execução');
select is(pg_temp.do_lugar(2)->>'esperando', '0', 'em execução não é espera');
select is(pg_temp.do_lugar(3)->>'produtores', '0', 'lugar vazio aparece com zero');
select is(pg_temp.do_lugar(3)->>'em_uso', 'false', 'e pode ser excluído');
select is(pg_temp.do_lugar(1)->>'em_uso', 'true', 'lugar com gente não');
select throws_ok($$delete from public.settlements where id = '40000000-0000-0000-0001-000000000001'$$, '23503', null, 'o banco também recusa');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->>'total', '3', 'quem falta: produtores menos atendidos');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->>'pediram', '1', 'pedido cancelado não conta');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->'lista'->0->>'nome', 'Bia 40', 'quem já pediu vem na frente');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->'lista'->0->>'pedido', '2045-02-10', 'com o pedido mais antigo');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->'lista'->1->>'entrega', 'true', 'mostra quem já recebeu entrega');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->'lista'->2->>'entrega', 'false', 'entrega só marcada não conta');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001', 2, 2)->'lista'->0->>'nome', 'Davi 40', 'a segunda parte continua de onde parou');
select is(jsonb_array_length(public.assentamento_faltam('40000000-0000-0000-0001-000000000001', 2, 0)->'lista'), 2, 'cada parte no tamanho pedido');
select is(jsonb_array_length(public.assentamento_faltam('40000000-0000-0000-0001-000000000001', null, 0)->'lista'), 3, 'sem limite vem tudo, para o papel');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000002')->'lista'->0->>'execucao', 'true', 'avisa quem está sendo atendido agora');
reset role;

select pg_temp.sou('assist'); set local role authenticated;
select is(pg_temp.do_lugar(1)->>'produtores', '4', 'Assistente de Campo pode consultar');
reset role;
select pg_temp.sou('op'); set local role authenticated;
select is(public.assentamentos_resumo(), '[]'::jsonb, 'operador não recebe os números');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->>'total', '0', 'nem a lista de pessoas');
reset role;
select pg_temp.sou('mot'); set local role authenticated;
select is(public.assentamentos_resumo(), '[]'::jsonb, 'motorista também não');
select is(public.assentamento_faltam('40000000-0000-0000-0001-000000000001')->'lista', '[]'::jsonb, 'nem os nomes');
reset role;
select * from finish();
rollback;
