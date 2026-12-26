-- Permissões por cargo: o que a tela não oferece, o banco também não aceita (dados fictícios).
begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text, ativo boolean);
insert into gente values
  ('pleno',  '30000000-0000-0000-0000-0000000000a1', 'admin',     'Supervisor',          true),
  ('coord',  '30000000-0000-0000-0000-0000000000a2', 'admin',     'Coordenador',         true),
  ('assist', '30000000-0000-0000-0000-0000000000a3', 'admin',     'Assistente de Campo', true),
  ('op1',    '30000000-0000-0000-0000-0000000000b1', 'operator',  null,                  true),
  ('op2',    '30000000-0000-0000-0000-0000000000b2', 'operator',  null,                  true),
  ('saiu',   '30000000-0000-0000-0000-0000000000b3', 'operator',  null,                  false),
  ('mot',    '30000000-0000-0000-0000-0000000000c1', 'motorista', 'Motorista',           true);
insert into auth.users (id, instance_id, aud, role, email)
  select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '30@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '30@teste.local', 'Pessoa ' || q from gente on conflict (id) do nothing;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, ativo from gente;

create function pg_temp.sou(_q text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) values ('30000000-0000-0000-0001-000000000001', 'PA Teste 30');
insert into public.demand_types (id, name, category) values
  ('30000000-0000-0000-0002-000000000001', 'Gradagem 30', 'patrulha_mecanizada'), ('30000000-0000-0000-0002-000000000002', 'Alevinos 30', 'entregas');
insert into public.producers (id, name, cpf, settlement_id) values
  ('30000000-0000-0000-0003-000000000001', 'Produtor 30', '52998224725', '30000000-0000-0000-0001-000000000001'),
  ('30000000-0000-0000-0003-000000000002', 'Produtor 30 B', '11144477735', '30000000-0000-0000-0001-000000000001');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, position, dam_issued, dam_value)
select ('30000000-0000-0000-0004-00000000000' || n)::uuid, '30000000-0000-0000-0003-000000000001', '30000000-0000-0000-0002-000000000001',
       '30000000-0000-0000-0001-000000000001', current_date, 'pending', g.id, n, true, 100
  from (values (1, 'op1'), (2, 'op2'), (3, 'op2')) v(n, q) join gente g on g.q = v.q;
insert into public.deliveries (id, producer_id, demand_type_id, quantity) values
  ('30000000-0000-0000-0005-000000000001', '30000000-0000-0000-0003-000000000001', '30000000-0000-0000-0002-000000000002', 5);
insert into public.sefaz_producers (id, name, cpf) values ('30000000-0000-0000-0006-000000000001', 'Sefaz 30', '52998224725');
insert into public.patrimony (id, name, patrimony_number, value) values ('30000000-0000-0000-0007-000000000001', 'Bem 30', 'P-30', 1000);
insert into public.app_counters (key, value) values ('comunicado_dam', 10) on conflict (key) do update set value = 10;

-- ─── Sem login ──────────────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.next_comunicado_dam() $$, '42501', null, 'sem login não emite comunicado');
select throws_ok($$ select public.batch_update_service_positions('[]') $$, '42501', null, 'sem login não muda a ordem');
reset role;

-- ─── Conta desativada ───────────────────────────────────────────────────────
select pg_temp.sou('saiu'); set local role authenticated;
select is((select count(*)::int from public.profiles), 1, 'desativado vê só o próprio cadastro');
select is((select count(*)::int from public.settlements), 0, 'desativado não lê cadastros');
select is((select count(*)::int from public.services), 0, 'desativado não lê atendimentos');
reset role;

-- ─── Motorista ──────────────────────────────────────────────────────────────
select pg_temp.sou('mot'); set local role authenticated;
select is((select count(*)::int from public.profiles), 1, 'motorista vê só o próprio cadastro');
select is((select count(*)::int from public.fleet_documents), 0, 'motorista não lê documentos da frota');
reset role;

-- ─── Operador ───────────────────────────────────────────────────────────────
select pg_temp.sou('op1'); set local role authenticated;
select is((select count(*)::int from public.sefaz_producers), 0, 'operador não lê a SEFAZ');
select is((select count(*)::int from public.patrimony), 0, 'operador não lê o patrimônio');
select is((select count(*)::int from public.admin_producer_cpfs()), 0, 'operador não lê CPF');
select throws_ok($$ update public.services set dam_paid = true where id = '30000000-0000-0000-0004-000000000001' $$, '42501', null, 'operador não marca a DAM');
select throws_ok($$ update public.services set dam_value = 1 where id = '30000000-0000-0000-0004-000000000001' $$, '42501', null, 'operador não muda o valor da DAM');
select throws_ok($$ update public.services set worked_hours = 9999 where id = '30000000-0000-0000-0004-000000000001' $$, '42501', null, 'operador não lança horas');
select throws_ok($$ update public.services set status = 'cancelled' where id = '30000000-0000-0000-0004-000000000001' $$, '42501', null, 'operador não cancela');
select throws_ok($$ insert into public.services (producer_id, demand_type_id, scheduled_date) values ('30000000-0000-0000-0003-000000000001', '30000000-0000-0000-0002-000000000001', current_date) $$, '42501', null, 'operador não cadastra atendimento');
delete from public.deliveries where id = '30000000-0000-0000-0005-000000000001';
select lives_ok($$ select public.batch_update_service_positions('[{"id":"30000000-0000-0000-0004-000000000001","position":51},{"id":"30000000-0000-0000-0004-000000000002","position":52}]') $$, 'operador reordena a fila sem erro');
-- o que o aplicativo do operador grava, na ordem (useOperatorQueue.ts)
select lives_ok($$ update public.services set status = 'in_progress', started_at = now(), operator_id = auth.uid(), latitude = -10.6, longitude = -51.6 where id = '30000000-0000-0000-0004-000000000001' $$, 'operador inicia');
select lives_ok($$ update public.services set loaded_at = now() where id = '30000000-0000-0000-0004-000000000001' $$, 'operador registra carregamento');
select lives_ok($$ update public.services set delivered_at = now() where id = '30000000-0000-0000-0004-000000000001' $$, 'operador registra entrega');
select lives_ok($$ update public.services set status = 'completed', completed_at = now(), sync_status = 'synced', operator_id = auth.uid() where id = '30000000-0000-0000-0004-000000000001' $$, 'operador finaliza');
select lives_ok($$ update public.services set status = 'completed', completed_at = now(), sync_status = 'synced', operator_id = auth.uid() where id = '30000000-0000-0000-0004-000000000001' $$, 'reenvio da finalização não trava a fila do celular');
reset role;
select is((select status from public.services where id = '30000000-0000-0000-0004-000000000001'), 'completed', 'atendimento finalizado');
select is((select count(*)::int from public.deliveries where id = '30000000-0000-0000-0005-000000000001'), 1, 'operador não apaga entrega');
select is((select string_agg(position::text, ',' order by id) from public.services where id::text like '30000000-0000-0000-0004-%'), '51,2,3', 'operador só muda a ordem do que é dele');
-- divide o assentamento: a fila do colega aparece para ele, então pode reordenar
insert into public.operator_settlements (operator_id, settlement_id) select id, '30000000-0000-0000-0001-000000000001' from gente where q = 'op1';
select pg_temp.sou('op1'); set local role authenticated;
select public.batch_update_service_positions('[{"id":"30000000-0000-0000-0004-000000000002","position":60}]');
reset role;
select is((select position from public.services where id = '30000000-0000-0000-0004-000000000002'), 60, 'operador reordena fila de assentamento compartilhado');

-- ─── Assistente de Campo ────────────────────────────────────────────────────
select pg_temp.sou('assist'); set local role authenticated;
select ok((select count(*) from public.services) >= 3, 'assistente consulta atendimentos');
select is((select count(*)::int from public.admin_producer_cpfs()), 0, 'assistente não lê CPF');
update public.services set notes = 'x' where id = '30000000-0000-0000-0004-000000000002';
delete from public.producers where id = '30000000-0000-0000-0003-000000000002';
select throws_ok($$ update public.profiles set job_title = 'Supervisor' where id = auth.uid() $$, '23514', null, 'assistente não muda o próprio cargo');
select lives_ok($$ update public.profiles set name = 'Outro Nome' where id = auth.uid() $$, 'assistente muda o próprio nome');
reset role;
select is((select notes from public.services where id = '30000000-0000-0000-0004-000000000002'), null, 'assistente não edita atendimento');
select is((select count(*)::int from public.producers where id = '30000000-0000-0000-0003-000000000002'), 1, 'assistente não exclui produtor');

-- ─── Coordenador ────────────────────────────────────────────────────────────
select pg_temp.sou('coord'); set local role authenticated;
select lives_ok($$ update public.services set notes = 'ok', status = 'proximo', operator_id = null where id = '30000000-0000-0000-0004-000000000003' $$, 'coordenador edita atendimento');
select lives_ok($$ insert into public.services (producer_id, demand_type_id, scheduled_date, dam_issued) values ('30000000-0000-0000-0003-000000000001', '30000000-0000-0000-0002-000000000001', current_date, true) $$, 'coordenador cadastra atendimento');
select lives_ok($$ update public.services set dam_paid = true, dam_paid_at = '2026-12-10' where id = '30000000-0000-0000-0004-000000000003' $$, 'coordenador informa que a DAM foi paga');
select is((select (dam_paid, dam_paid_at, dam_revisao_pago_em, dam_revisao_por = auth.uid(), dam_revisao_em is not null)::text from public.services where id = '30000000-0000-0000-0004-000000000003'), '(f,,2026-12-10,t,t)', '... mas ela fica em revisão, não paga');
select lives_ok($$ update public.services set notes = 'outra coisa', dam_paid = false where id = '30000000-0000-0000-0004-000000000003' $$, 'coordenador edita outra coisa');
select ok((select dam_revisao_em is not null from public.services where id = '30000000-0000-0000-0004-000000000003'), '... e a revisão continua de pé');
select throws_ok($$ update public.services set dam_value = 5 where id = '30000000-0000-0000-0004-000000000003' $$, '23514', null, 'coordenador não muda o valor da DAM');
select throws_ok($$ insert into public.user_roles (user_id, role) select id, 'admin' from gente where q = 'op2' $$, '42501', null, 'coordenador não dá acesso de administrador');
update public.user_roles set is_active = false where user_id = (select id from gente where q = 'pleno');
select throws_ok($$ select public.next_comunicado_dam() $$, '42501', null, 'coordenador não emite comunicado da DAM');
select ok((select count(*) from public.admin_producer_cpfs()) >= 2, 'coordenador lê CPF');
reset role;
select is((select is_active from public.user_roles where user_id = (select id from gente where q = 'pleno')), true, 'coordenador não desliga o acesso de outro');

-- ─── Admin pleno ────────────────────────────────────────────────────────────
select pg_temp.sou('pleno'); set local role authenticated;
select lives_ok($$ update public.services set dam_paid = true, dam_paid_at = current_date, dam_value = 120 where id = '30000000-0000-0000-0004-000000000002' $$, 'admin pleno registra a DAM');
select lives_ok($$ update public.services set dam_paid = true where id = '30000000-0000-0000-0004-000000000003' $$, 'admin pleno confirma a DAM em revisão');
select is((select (dam_paid, dam_paid_at, dam_revisao_em, dam_revisao_por, dam_revisao_pago_em)::text from public.services where id = '30000000-0000-0000-0004-000000000003'), '(t,2026-12-10,,,)', '... vira paga com a data informada e sai da revisão');
select is(public.next_comunicado_dam(), 11, 'admin pleno emite o comunicado');
select lives_ok($$ update public.profiles set job_title = 'Coordenador' where id = (select id from gente where q = 'assist') $$, 'admin pleno muda cargo');
select lives_ok($$ delete from public.producers where id = '30000000-0000-0000-0003-000000000002' $$, 'admin pleno exclui produtor');
reset role;
select is((select count(*)::int from public.producers where id = '30000000-0000-0000-0003-000000000002'), 0, 'produtor excluído');

select * from finish();
rollback;
