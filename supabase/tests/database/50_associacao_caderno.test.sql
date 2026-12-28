-- Caderno da associação (dados fictícios). A Secretaria vê o que a associação cadastra;
-- a associação não vê nada da Secretaria nem de outra associação.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- ─── Barreiras de estrutura: valem para o que for criado no futuro ──────────
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and c.relname not in ('associacao_produtores', 'associacao_usuarios', 'associacao_atendimentos')
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                        and p.policyname = 'bloqueia_associacao' and p.permissive = 'RESTRICTIVE')),
  null, 'TODA tabela barra o usuário de associação');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
    and policyname = 'bloqueia_associacao_arquivos' and permissive = 'RESTRICTIVE'), 1, 'os arquivos barram a associação');
-- Função que passa por cima das regras: só entra nesta lista depois de alguém conferir o que ela entrega.
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('authenticated', p.oid, 'execute')
      and p.proname <> all (array[
        'admin_producer_cpfs','admin_profile_cpfs','batch_update_service_positions','bootstrap_first_admin','condutor_registrar_ponto',
        'conta_ativa','decrypt_cpf','desfazer_unificacao','eh_admin_pleno','eh_associacao','eh_escritorio','encrypt_cpf','has_any_admin',
        'has_role','is_coordenador','maquina_cedida_a_mim','meu_condutor_id','minha_associacao','minha_secretaria','minhas_viagens',
        'next_comunicado_dam','opcoes_do_caderno','operator_shares_service','pode_aprovar_viagem','pode_enviar_foto_viagem',
        'pode_gerir_associacoes','pode_gerir_oficios','produtores_parecidos','secretaria_do_usuario','secretarias_visiveis',
        'sou_condutor_da_viagem','transparencia_resumo','unificar_produtores','urb_abrir_ordem','urb_atualizar_ordem','urb_captura',
        'urb_equipe','urb_marcar_manual','urb_validar_ocorrencia'])),
  null, 'nenhuma função nova passa por cima das regras sem conferência');

-- ─── Dados ───────────────────────────────────────────────────────────────────
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) values
  ('a5000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'escritorio50@teste.local'),
  ('a5000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'assoc-a50@teste.local'),
  ('a5000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'assoc-b50@teste.local'),
  ('a5000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'operador50@teste.local');
insert into public.profiles (id, email, name) select id, email, 'Teste 50' from auth.users where email like '%50@teste.local' on conflict (id) do nothing;
delete from public.user_roles where user_id::text like 'a5000000-%';
insert into public.user_roles (user_id, role) values
  ('a5000000-0000-0000-0000-000000000001', 'admin'), ('a5000000-0000-0000-0000-00000000000a', 'associacao'),
  ('a5000000-0000-0000-0000-00000000000b', 'associacao'), ('a5000000-0000-0000-0000-000000000002', 'operator');
insert into public.associacoes (id, nome) values
  ('a5000000-0000-0000-0000-0000000000a1', 'Associação Teste A'), ('a5000000-0000-0000-0000-0000000000b1', 'Associação Teste B');
insert into public.associacao_usuarios (user_id, associacao_id, funcao) values
  ('a5000000-0000-0000-0000-00000000000a', 'a5000000-0000-0000-0000-0000000000a1', 'presidente'),
  ('a5000000-0000-0000-0000-00000000000b', 'a5000000-0000-0000-0000-0000000000b1', 'colaborador');
insert into public.settlements (id, name) values ('a5000000-0000-0000-0000-00000000005a', 'PA Teste 50');
insert into public.producers (id, name, cpf, settlement_id) values ('a5000000-0000-0000-0000-000000000101', 'Produtor Secretaria 50', '00000000001', 'a5000000-0000-0000-0000-00000000005a');
insert into public.demand_types (id, name, category) values ('a5000000-0000-0000-0000-000000000201', 'Grade Teste 50', 'patrulha_mecanizada');
insert into public.services (producer_id, demand_type_id, settlement_id, scheduled_date, status) values
  ('a5000000-0000-0000-0000-000000000101', 'a5000000-0000-0000-0000-000000000201', 'a5000000-0000-0000-0000-00000000005a', current_date, 'pending');
insert into public.machinery (id, name, patrimony_number) values ('a5000000-0000-0000-0000-000000000301', 'Trator Cedido 50', 'PAT-50A'), ('a5000000-0000-0000-0000-000000000302', 'Trator Secretaria 50', 'PAT-50B');
insert into public.associacao_cessoes (associacao_id, machinery_id, data_cessao) values ('a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000301', current_date);
insert into public.associacao_atendimentos (id, associacao_id, producer_id, demand_type_id, data_atendimento) values
  ('a5000000-0000-0000-0000-000000000401', 'a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000101', 'a5000000-0000-0000-0000-000000000201', current_date);
insert into storage.objects (bucket_id, name) values ('avatars', 'teste50/foto.jpg');
insert into public.associacao_produtores (id, associacao_id, nome, cpf, comunidade, associado) values
  ('a5000000-0000-0000-0000-000000000b01', 'a5000000-0000-0000-0000-0000000000b1', 'Produtor da B', '00000000002', 'Comunidade B', true);

-- Conta linhas de todas as tabelas com os olhos de quem está logado.
create function pg_temp.o_que_vejo() returns text[] language plpgsql as $$
declare t text; tem boolean; lista text[] := '{}';
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1 loop
    begin execute format('select exists (select 1 from public.%I)', t) into tem;
    exception when insufficient_privilege then tem := false; end;
    if tem then lista := lista || t; end if;
  end loop;
  return lista;
end $$;

-- ── Associação A ──
select set_config('request.jwt.claims', '{"sub":"a5000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
select is(pg_temp.o_que_vejo(), array['associacao_usuarios', 'profiles', 'user_roles'], 'A, antes de cadastrar, só vê o próprio acesso');
select is((select count(*)::int from public.profiles), 1, 'só o próprio perfil');
select is((select count(*)::int from storage.objects), 0, 'nenhum arquivo do sistema');
select is((select count(*)::int from public.associacao_atendimentos), 0, 'não vê o que a equipe lançou para ela');
select is((select count(*)::int from public.associacao_produtores), 0, 'não vê produtor da B');
select is(public.opcoes_do_caderno() -> 'maquinas' -> 0 ->> 'nome', 'Trator Cedido 50', 'só a máquina cedida a ela');
select is(jsonb_array_length(public.opcoes_do_caderno() -> 'maquinas'), 1, 'e nenhuma outra');
select lives_ok($$ insert into public.associacao_produtores (id, nome, cpf, comunidade, associado, latitude, longitude)
  values ('a5000000-0000-0000-0000-000000000a01', 'Produtor da A', '00000000001', 'Comunidade A', false, -10.6, -51.5) $$, 'A cadastra produtor (mesmo CPF que existe na Secretaria)');
select throws_ok($$ insert into public.associacao_produtores (nome, cpf, comunidade, associado) values ('Repetido', '00000000001', 'Comunidade A', true) $$, '23505', null, 'CPF repetido no mesmo cadastro é recusado');
select throws_ok($$ insert into public.associacao_produtores (associacao_id, nome, cpf, comunidade, associado) values ('a5000000-0000-0000-0000-0000000000b1', 'Intruso', '00000000003', 'X1', true) $$, '42501', null, 'não cadastra na outra associação');
select lives_ok($$ insert into public.associacao_atendimentos (id, associacao_id, associado_id, demand_type_id, data_atendimento, situacao, machinery_id)
  values ('a5000000-0000-0000-0000-000000000402', 'a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000a01', 'a5000000-0000-0000-0000-000000000201', current_date, 'fila', 'a5000000-0000-0000-0000-000000000301') $$, 'A lança atendimento');
select is((select produtor_nome from public.associacao_atendimentos where id = 'a5000000-0000-0000-0000-000000000402'), 'Produtor da A', 'o nome vem do cadastro dela');
select throws_ok($$ insert into public.associacao_atendimentos (associacao_id, associado_id, demand_type_id, data_atendimento)
  values ('a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000b01', 'a5000000-0000-0000-0000-000000000201', current_date) $$, '42501', null, 'não usa produtor da outra associação');
select throws_ok($$ insert into public.associacao_atendimentos (associacao_id, producer_id, demand_type_id, data_atendimento)
  values ('a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000101', 'a5000000-0000-0000-0000-000000000201', current_date) $$, '42501', null, 'não usa produtor da Secretaria');
select throws_ok($$ insert into public.associacao_atendimentos (associacao_id, associado_id, demand_type_id, data_atendimento, machinery_id)
  values ('a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000a01', 'a5000000-0000-0000-0000-000000000201', current_date, 'a5000000-0000-0000-0000-000000000302') $$, '42501', null, 'não usa máquina que não foi cedida');
select throws_ok($$ insert into public.settlements (name) values ('Intruso 50') $$, '42501', null, 'não escreve em tabela da Secretaria');
select throws_ok($$ insert into public.associacao_usuarios (user_id, associacao_id, funcao) values ('a5000000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-0000000000a1', 'colaborador') $$, '42501', null, 'não dá acesso a ninguém');
update public.profiles set job_title = 'Supervisor' where id = 'a5000000-0000-0000-0000-00000000000a';
reset role;
select is((select job_title from public.profiles where id = 'a5000000-0000-0000-0000-00000000000a'), null, 'não muda o próprio perfil');

-- ── Secretaria ──
select set_config('request.jwt.claims', '{"sub":"a5000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.associacao_produtores where associacao_id::text like 'a5000000-%'), 2, 'a Secretaria vê os cadastros das associações');
update public.associacao_produtores set nome = 'Mudado pela Secretaria' where id = 'a5000000-0000-0000-0000-000000000a01';
select is((select nome from public.associacao_produtores where id = 'a5000000-0000-0000-0000-000000000a01'), 'Produtor da A', 'mas não altera o cadastro delas');
select throws_ok($$ update public.associacao_atendimentos set observacao = 'nota interna' where id = 'a5000000-0000-0000-0000-000000000402' $$, '42501', null, 'nem escreve no atendimento que elas lançaram');
select throws_ok($$ insert into public.associacao_atendimentos (associacao_id, associado_id, demand_type_id, data_atendimento)
  values ('a5000000-0000-0000-0000-0000000000a1', 'a5000000-0000-0000-0000-000000000a01', 'a5000000-0000-0000-0000-000000000201', current_date) $$, '42501', null, 'nem lança usando o cadastro delas');
select throws_ok($$ delete from public.associacao_atendimentos where id = 'a5000000-0000-0000-0000-000000000402' $$, '42501', null, 'nem apaga o que elas lançaram');
select lives_ok($$ update public.associacao_atendimentos set observacao = 'ajuste' where id = 'a5000000-0000-0000-0000-000000000401' $$, 'o que a equipe lançou continua editável por ela');
reset role;

-- ── Operador ──
select set_config('request.jwt.claims', '{"sub":"a5000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.associacao_produtores), 0, 'operador não vê os cadastros das associações');
select is((select count(*)::int from public.settlements where id = 'a5000000-0000-0000-0000-00000000005a'), 1, 'operador continua vendo o que já via');
reset role;

-- ── Acesso desativado ──
update public.user_roles set is_active = false where user_id = 'a5000000-0000-0000-0000-00000000000a';
select set_config('request.jwt.claims', '{"sub":"a5000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.associacao_produtores) + (select count(*)::int from public.associacao_atendimentos)
  + (select count(*)::int from public.settlements) + (select count(*)::int from storage.objects), 0, 'desativado não vê nada');
select is(public.opcoes_do_caderno(), null, 'nem as listas');
reset role;

select * from finish();
rollback;
