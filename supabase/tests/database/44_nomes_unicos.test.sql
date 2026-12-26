-- Nomes que não se repetem em assentamentos, serviços e glebas (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);
insert into public.settlements (id, name) values ('44000000-0000-0000-0001-000000000001', 'PA Açaí 44'), ('44000000-0000-0000-0001-000000000002', 'PA Outro 44');
insert into public.demand_types (id, name, category) values ('44000000-0000-0000-0002-000000000001', 'Gradagem Média 44', 'patrulha_mecanizada');
insert into public.glebas (name, settlement_id) values ('GLEBA A 44', '44000000-0000-0000-0001-000000000001');

select throws_ok($$ insert into public.settlements (name) values ('PA Açaí 44') $$, '23505', null, 'assentamento igual é recusado');
select throws_ok($$ insert into public.settlements (name) values ('  pa  ACAI 44 ') $$, '23505', null, 'sem acento, em maiúscula ou com espaço a mais também');
select lives_ok($$ insert into public.settlements (name) values ('PA Açaí 44 B') $$, 'nome diferente entra');
select throws_ok($$ update public.settlements set name = 'pa açaí 44' where id = '44000000-0000-0000-0001-000000000002' $$, '23505', null, 'mudar para um nome que já existe é recusado');
select lives_ok($$ update public.settlements set name = 'PA ACAÍ 44' where id = '44000000-0000-0000-0001-000000000001' $$, 'arrumar o próprio nome pode');
select throws_ok($$ insert into public.demand_types (name, category) values ('gradagem media 44', 'patrulha_mecanizada') $$, '23505', null, 'serviço igual é recusado');
select throws_ok($$ insert into public.glebas (name, settlement_id) values ('Gleba A 44', '44000000-0000-0000-0001-000000000001') $$, '23505', null, 'gleba igual no mesmo assentamento é recusada');
select lives_ok($$ insert into public.glebas (name, settlement_id) values ('GLEBA A 44', '44000000-0000-0000-0001-000000000002') $$, 'gleba de mesmo nome em outro assentamento pode');
insert into public.secretarias (id, slug, cidade, nome) values ('44000000-0000-0000-0000-0000000000b0', 'teste-44', 'Cidade 44', 'Secretaria 44');
select lives_ok($$ insert into public.settlements (name, secretaria_id) values ('PA Outro 44', '44000000-0000-0000-0000-0000000000b0') $$, 'outra secretaria pode usar o mesmo nome de assentamento');
select lives_ok($$ insert into public.demand_types (name, category, secretaria_id) values ('Gradagem Média 44', 'patrulha_mecanizada', '44000000-0000-0000-0000-0000000000b0') $$, 'e de serviço');
select * from finish();
rollback;
