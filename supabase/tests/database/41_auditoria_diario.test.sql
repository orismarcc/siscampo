-- Auditoria: diário, busca no histórico inteiro, história de um registro e quem pode ver (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text, ativo boolean);
insert into gente values ('pleno', '41000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor', true), ('coord', '41000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador', true), ('assist', '41000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo', true),
  ('op', '41000000-0000-0000-0000-0000000000b1', 'operator', null, true), ('mot', '41000000-0000-0000-0000-0000000000c1', 'motorista', 'Motorista', true);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '41@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '41@teste.local', 'Pessoa ' || q || ' 41' from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, ativo from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) values ('41000000-0000-0000-0001-000000000001', 'PA Um 41'), ('41000000-0000-0000-0001-000000000002', 'PA Dois 41');
insert into public.demand_types (id, name, category) values ('41000000-0000-0000-0002-000000000001', 'Grade 41', 'patrulha_mecanizada');
insert into public.producers (id, name, cpf, settlement_id) values ('41000000-0000-0000-0003-000000000001', 'Zuleide Quarentaeum', '52998224725', '41000000-0000-0000-0001-000000000001'), ('41000000-0000-0000-0003-000000000002', 'Bento Açaí 41', '11144477735', '41000000-0000-0000-0001-000000000001');
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status) values ('41000000-0000-0000-0004-000000000001', '41000000-0000-0000-0003-000000000001', '41000000-0000-0000-0002-000000000001', '41000000-0000-0000-0001-000000000001', '2045-03-01', 'pending');
-- O que a preparação gravou sozinha sai, para sobrar só a história abaixo.
delete from public.audit_log where record_id::text like '41000000-%' or coalesce(new_data, old_data)->>'user_id' like '41000000-%';
insert into public.audit_log (id, table_name, record_id, action, actor_id, changed_fields, old_data, new_data, changed_at) values
  ('41000000-0000-0000-0009-000000000001', 'services', '41000000-0000-0000-0004-000000000001', 'INSERT', '41000000-0000-0000-0000-0000000000a1', null, null, '{"producer_id": "41000000-0000-0000-0003-000000000001", "demand_type_id": "41000000-0000-0000-0002-000000000001", "status": "pending", "dam_value": null, "dam_receipt_url": null}', '2045-03-08 12:00+00'),
  ('41000000-0000-0000-0009-000000000002', 'services', '41000000-0000-0000-0004-000000000001', 'UPDATE', '41000000-0000-0000-0000-0000000000a2', array['dam_receipt_url', 'dam_value'], '{"producer_id": "41000000-0000-0000-0003-000000000001", "demand_type_id": "41000000-0000-0000-0002-000000000001", "status": "pending", "dam_value": null, "dam_receipt_url": null}', '{"producer_id": "41000000-0000-0000-0003-000000000001", "demand_type_id": "41000000-0000-0000-0002-000000000001", "status": "pending", "dam_value": 320, "dam_receipt_url": "https://x/segredo.pdf"}', '2045-03-10 12:00+00'),
  ('41000000-0000-0000-0009-000000000003', 'services', '41000000-0000-0000-0004-000000000001', 'UPDATE', '41000000-0000-0000-0000-0000000000a1', array['operator_id'], '{"producer_id": "41000000-0000-0000-0003-000000000001", "status": "pending", "operator_id": null}', '{"producer_id": "41000000-0000-0000-0003-000000000001", "status": "pending", "operator_id": "41000000-0000-0000-0000-0000000000b1"}', '2045-03-12 02:30+00'),
  ('41000000-0000-0000-0009-000000000004', 'producers', '41000000-0000-0000-0003-000000000002', 'UPDATE', null, array['cpf_encrypted', 'settlement_id'], '{"name": "Bento Açaí 41", "cpf_encrypted": "abc", "settlement_id": "41000000-0000-0000-0001-000000000001"}', '{"name": "Bento Açaí 41", "cpf_encrypted": "def", "settlement_id": "41000000-0000-0000-0001-000000000002"}', '2045-03-12 12:00+00'),
  ('41000000-0000-0000-0009-000000000005', 'producers', '41000000-0000-0000-0003-0000000000f1', 'DELETE', '41000000-0000-0000-0000-0000000000a1', null, '{"name": "Gildásio Sumido 41"}', null, '2045-03-13 12:00+00'),
  ('41000000-0000-0000-0009-000000000006', 'user_roles', (select id from public.user_roles where user_id = '41000000-0000-0000-0000-0000000000b1'), 'UPDATE', null, array['is_active'], '{"user_id": "41000000-0000-0000-0000-0000000000b1", "role": "operator", "is_active": true}', '{"user_id": "41000000-0000-0000-0000-0000000000b1", "role": "operator", "is_active": false}', '2045-03-13 13:00+00'),
  ('41000000-0000-0000-0009-000000000007', 'auth.users', '41000000-0000-0000-0000-0000000000b1', 'PASSWORD_RESET', '41000000-0000-0000-0000-0000000000a1', null, null, '{"senha_redefinida": true}', '2045-03-14 04:30+00');

select ok(not has_function_privilege('anon', 'public.auditoria_diario(date, text, date, text, text, text, text, integer, timestamptz, uuid, text)', 'execute'), 'sem login não chama o diário');
select ok(not has_function_privilege('anon', 'public.auditoria_registro(text, uuid)', 'execute'), 'nem a história');
select ok(not has_function_privilege('anon', 'public.auditoria_nomes(uuid[])', 'execute'), 'nem os nomes');

select pg_temp.sou('pleno'); set local role authenticated;
create temp table d as select public.auditoria_diario('2045-03-14') as r;
select is((select r->>'total' from d), '7', 'os sete dias até 14/03');
select is((select r->'quadros' from d), '{"tudo": 7, "valores": 1, "exclusoes": 1, "acessos": 2}'::jsonb, 'cada assunto com o seu total');
select is((select jsonb_array_length(r->'colunas') from d), 7, 'sete colunas');
select is((select r->'colunas'->0 from d), '{"ini": "2045-03-08", "n": 1}'::jsonb, 'a primeira é o dia 8');
select is((select r->'colunas'->3 from d), '{"ini": "2045-03-11", "n": 1}'::jsonb, 'o que foi feito à noite conta no dia daqui');
select is((select r->'colunas'->6 from d), '{"ini": "2045-03-14", "n": 1}'::jsonb, 'a última é o dia pedido');
select is((select r->'linhas'->0->>'acao' from d), 'PASSWORD_RESET', 'a mais nova vem primeiro');
select is((select r->'nomes'->>(r->'linhas'->0->>'ref') from d), 'Pessoa op 41', 'com o nome de quem teve a senha trocada');
select is((select r->'nomes'->>(r->'linhas'->1->>'ref') from d), 'Pessoa op 41', 'o acesso leva ao nome da pessoa');
select is((select r->'linhas'->2->>'nome' from d), 'Gildásio Sumido 41', 'o excluído ainda tem nome');
select is((select r->'nomes'->>(r->'linhas'->3->'depois'->>'settlement_id') from d), 'PA Dois 41', 'o lugar sai com nome');
select is((select r->'linhas'->3->'depois'->>'cpf_encrypted' from d), '•', 'o CPF não sai');
select is((select r->'linhas'->3->>'quem' from d), null, 'sem pessoa anotada');
select is((select r->'nomes'->>(r->'linhas'->4->'depois'->>'operator_id') from d), 'Pessoa op 41', 'o operador sai com nome');
select is((select r->'linhas'->5->'depois' from d), '{"dam_value": 320, "dam_receipt_url": "•"}'::jsonb, 'só o que mudou, sem o endereço do arquivo');
select is((select r->'linhas'->5->'antes'->>'dam_receipt_url' from d), null, 'e dá para ver que antes não havia comprovante');
select is((select r->'nomes'->>(r->'linhas'->5->>'servico') from d), 'Grade 41', 'com o serviço');

select is(public.auditoria_diario('2045-03-14', _assunto => 'valores')->>'total', '1', 'filtra por valores');
select is(public.auditoria_diario('2045-03-14', _assunto => 'valores')->'quadros'->>'tudo', '7', 'sem mudar os totais dos quadros');
select is(public.auditoria_diario('2045-03-14', _coluna => '2045-03-13')->>'total', '2', 'um dia só');
select is(public.auditoria_diario('2045-03-14', _tabela => 'producers', _acao => 'UPDATE')->>'total', '1', 'por módulo e ação');
select is(public.auditoria_diario('2045-03-14', 'mes')->'colunas'->6, '{"ini": "2045-03-01", "n": 7}'::jsonb, 'por mês');
select is(public.auditoria_diario('2045-03-14', 'semana')->'colunas'->6, '{"ini": "2045-03-13", "n": 3}'::jsonb, 'a semana começa na segunda');
select is(public.auditoria_diario('2045-04-30', _assunto => 'exclusoes')->>'anterior', '2045-03-13', 'período vazio diz quando foi a anterior');
select is(jsonb_array_length(public.auditoria_diario('2045-03-14', _limite => 3)->'linhas'), 3, 'vem em partes');
select is(public.auditoria_diario('2045-03-14', _limite => 3, _antes => '2045-03-13 12:00+00', _antes_id => '41000000-0000-0000-0009-000000000005')->'linhas'->0->>'id', '41000000-0000-0000-0009-000000000004', 'a parte seguinte continua de onde parou');

select is(public.auditoria_diario(_busca => 'ZULEIDE quarentaeum')->>'total', '3', 'a busca olha o histórico inteiro e acha os atendimentos do produtor');
select is(public.auditoria_diario(_busca => 'acai 41')->>'total', '1', 'sem ligar para acento');
select is(public.auditoria_diario(_busca => 'gildasio')->>'total', '1', 'acha quem já foi excluído');
select is(public.auditoria_diario(_busca => 'pessoa op 41')->>'total', '2', 'acha o que mudou no acesso da pessoa');
select is(public.auditoria_diario(_busca => 'pessoa pleno 41')->>'total', '4', 'e o que a pessoa fez');

create temp table h as select public.auditoria_registro('services', '41000000-0000-0000-0004-000000000001') as r;
select is((select r->>'total' from h), '3', 'os três passos do atendimento');
select is((select r->'passos'->0->>'acao' from h), 'INSERT', 'do primeiro ao último');
select is((select r->'passos'->1->'depois'->>'status' from h), 'pending', 'cada passo leva a ficha inteira');
select is(public.auditoria_registro('profiles', '41000000-0000-0000-0000-0000000000b1')->>'total', '2', 'a história da pessoa junta acesso e senha');
reset role;

select pg_temp.sou('coord'); set local role authenticated;
select is(public.auditoria_diario('2045-03-14')->>'total', '7', 'o Coordenador vê, como antes');
reset role; select pg_temp.sou('assist'); set local role authenticated;
select is(public.auditoria_diario('2045-03-14')->>'total', '0', 'o Assistente de Campo não');
reset role; select pg_temp.sou('op'); set local role authenticated;
select is((select count(*) from public.audit_log)::int, 0, 'o operador também não, nem direto na tabela');
reset role; select pg_temp.sou('pleno'); set local role authenticated;
select throws_ok($$update public.audit_log set actor_id = null where id = '41000000-0000-0000-0009-000000000001'$$, '42501', null, 'e ninguém altera o histórico');
reset role;
select * from finish();
rollback;
