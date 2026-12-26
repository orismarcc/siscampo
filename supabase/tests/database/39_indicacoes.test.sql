-- Indicações: quem vê, quem muda e os números de cada colaborador (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text);
insert into gente values ('pleno', '39000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor'), ('coord', '39000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador'),
  ('assist', '39000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo'), ('op', '39000000-0000-0000-0000-0000000000b1', 'operator', null), ('mot', '39000000-0000-0000-0000-0000000000c1', 'motorista', 'Motorista');
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '39@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '39@teste.local', 'Pessoa ' || q from gente on conflict (id) do nothing;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, true from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) values ('39000000-0000-0000-0001-000000000001', 'PA Um 39'), ('39000000-0000-0000-0001-000000000002', 'PA Dois 39');
insert into public.demand_types (id, name, category) values ('39000000-0000-0000-0002-000000000001', 'Grade 39', 'patrulha_mecanizada'), ('39000000-0000-0000-0002-000000000002', 'PC 39', 'patrulha_mecanizada');
insert into public.producers (id, name, cpf, settlement_id) values ('39000000-0000-0000-0003-000000000001', 'Produtor 39', '52998224725', '39000000-0000-0000-0001-000000000001');

select ok(not has_table_privilege('anon', 'public.indicadores', 'select'), 'sem login não lê');
select ok(not has_function_privilege('anon', 'public.colaboradores_resumo(text)', 'execute'), 'sem login não chama');
select ok((select relrowsecurity from pg_class where oid = 'public.indicadores'::regclass), 'tabela protegida');

select pg_temp.sou('coord'); set local role authenticated;
select lives_ok($$insert into public.indicadores (id, nome) values ('39000000-0000-0000-0009-000000000001', 'Vera Inventada 39'), ('39000000-0000-0000-0009-000000000002', 'Beto Inventado 39')$$, 'Coordenador cadastra');
select throws_ok($$insert into public.indicadores (nome) values (' vera inventada 39 ')$$, '23505', null, 'nome repetido não entra');
select throws_ok($$insert into public.indicadores (nome, link) values ('Link 39', 'javascript:alert(1)')$$, '23514', null, 'só link seguro');
select throws_ok($$delete from public.indicadores where id = '39000000-0000-0000-0009-000000000002'$$, '23514', null, 'Coordenador não exclui');
reset role;

insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, completed_at, worked_hours, indicado_por)
select ('39000000-0000-0000-0004-00000000000' || n)::uuid, '39000000-0000-0000-0003-000000000001', ('39000000-0000-0000-0002-00000000000' || t)::uuid, ('39000000-0000-0000-0001-00000000000' || l)::uuid, '2045-01-10', st,
       '39000000-0000-0000-0000-0000000000b1', fim::timestamptz, h, case when i then '39000000-0000-0000-0009-000000000001'::uuid end
  from (values (1, 1, 1, 'completed', '2045-04-02 02:00+00', 5, true), (2, 1, 2, 'completed', '2045-04-01 15:00+00', 3, true), (3, 2, 1, 'completed', '2045-05-01 15:00+00', 2, false),
               (4, 2, 1, 'pending', null, null, true), (5, 2, 1, 'in_progress', null, null, true), (6, 2, 1, 'cancelled', null, 9, true)) v(n, t, l, st, fim, h, i);

select pg_temp.sou('pleno'); set local role authenticated;
select is(public.colaboradores_resumo()->'indicadores'->'39000000-0000-0000-0009-000000000001'->>'feitos', '2', 'feitos de quem indicou');
select is(public.colaboradores_resumo()->'indicadores'->'39000000-0000-0000-0009-000000000001'->>'esperando', '1', 'esperando');
select is(public.colaboradores_resumo()->'indicadores'->'39000000-0000-0000-0009-000000000001'->>'execucao', '1', 'em execução');
select is(public.colaboradores_resumo()->'indicadores'->'39000000-0000-0000-0009-000000000001'->>'cancelados', '1', 'cancelados');
select is((public.colaboradores_resumo()->'operadores'->'39000000-0000-0000-0000-0000000000b1'->>'horas')::numeric, 10::numeric, 'horas do operador, sem o cancelado');
select is(public.colaboradores_resumo()->'operadores'->'39000000-0000-0000-0000-0000000000b1'->>'dias', '2', 'finalizado à noite conta no dia daqui');
select is(public.colaboradores_resumo()->'operadores'->'39000000-0000-0000-0000-0000000000b1'->>'lugares', '2', 'assentamentos diferentes');
select is(public.colaboradores_resumo()->'operadores'->'39000000-0000-0000-0000-0000000000b1'->'tipos'->0->>'nome', 'Grade 39', 'o serviço mais feito vem primeiro');
select is(public.colaboradores_resumo()->'tecnicos'->'39000000-0000-0000-0000-0000000000b1', null, 'operador não aparece como técnico');
select throws_ok($$delete from public.indicadores where id = '39000000-0000-0000-0009-000000000001'$$, '23503', null, 'quem já indicou não some do histórico');
select lives_ok($$delete from public.indicadores where id = '39000000-0000-0000-0009-000000000002'$$, 'quem nunca indicou pode ser excluído');
reset role;

select pg_temp.sou('assist'); set local role authenticated;
select is((select count(*)::int from public.indicadores where nome like '%39'), 1, 'Assistente de Campo consulta');
select throws_ok($$insert into public.indicadores (nome) values ('Nao Pode 39')$$, '42501', null, 'mas não cadastra');
update public.indicadores set nome = 'Trocado 39' where id = '39000000-0000-0000-0009-000000000001';
reset role;
select is((select nome from public.indicadores where id = '39000000-0000-0000-0009-000000000001'), 'Vera Inventada 39', 'nem altera');

select pg_temp.sou('op'); set local role authenticated;
select is((select count(*)::int from public.indicadores), 0, 'operador não vê quem indica');
select is(public.colaboradores_resumo(), '{"operadores":{},"tecnicos":{},"indicadores":{}}'::jsonb, 'nem os números');
select throws_ok($$update public.services set indicado_por = null where id = '39000000-0000-0000-0004-000000000005'$$, '42501', null, 'nem muda a indicação do próprio atendimento');
select lives_ok($$update public.services set status = 'completed', completed_at = now() where id = '39000000-0000-0000-0004-000000000005'$$, 'e continua finalizando como antes');
reset role;
select is((select indicado_por from public.services where id = '39000000-0000-0000-0004-000000000005'), '39000000-0000-0000-0009-000000000001'::uuid, 'a indicação fica depois de finalizar');

select pg_temp.sou('mot'); set local role authenticated;
select is((select count(*)::int from public.indicadores), 0, 'motorista não vê');
select is(public.colaboradores_resumo(), '{"operadores":{},"tecnicos":{},"indicadores":{}}'::jsonb, 'nem os números dele');
reset role;
select * from finish();
rollback;
