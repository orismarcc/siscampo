-- Inteligência Urbana: permissões, junção de repetidos, validação e ordens (dados fictícios).
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;

insert into auth.users (id, instance_id, aud, role, email) values
  ('29000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adm29@teste.local'),
  ('29000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ope29@teste.local'),
  ('29000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mot29@teste.local'),
  ('29000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mot29b@teste.local');
insert into public.profiles (id, email, name) values
  ('29000000-0000-0000-0000-0000000000a1', 'adm29@teste.local', 'Admin 29'),
  ('29000000-0000-0000-0000-0000000000a2', 'ope29@teste.local', 'Operador 29'),
  ('29000000-0000-0000-0000-0000000000a3', 'mot29@teste.local', 'Motorista 29'),
  ('29000000-0000-0000-0000-0000000000a4', 'mot29b@teste.local', 'Motorista B 29')
on conflict (id) do nothing;
delete from public.user_roles where user_id::text like '29000000-%';
insert into public.user_roles (user_id, role) values
  ('29000000-0000-0000-0000-0000000000a1', 'admin'),
  ('29000000-0000-0000-0000-0000000000a2', 'operator'),
  ('29000000-0000-0000-0000-0000000000a3', 'motorista'),
  ('29000000-0000-0000-0000-0000000000a4', 'motorista');

-- Operador de OUTRA secretaria (não pode ver nem mexer em nada da Agricultura)
insert into public.secretarias (id, slug, cidade, nome) values ('29000000-0000-0000-0000-0000000000c0', 'teste-urb', 'Teste', 'Outra');
insert into auth.users (id, instance_id, aud, role, email) values
  ('29000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ope29c@teste.local');
insert into public.profiles (id, email, name) values ('29000000-0000-0000-0000-0000000000a5', 'ope29c@teste.local', 'Operador Outra 29') on conflict (id) do nothing;
update public.profiles set secretaria_id = '29000000-0000-0000-0000-0000000000c0' where id = '29000000-0000-0000-0000-0000000000a5';
insert into public.user_roles (user_id, role, secretaria_id) values ('29000000-0000-0000-0000-0000000000a5', 'operator', '29000000-0000-0000-0000-0000000000c0');

-- Sessões e fotos preparadas direto (como o envio do celular faria)
insert into public.urb_sessoes (id, criada_por, veiculo) values
  ('29000000-0000-0000-0000-0000000000b1', '29000000-0000-0000-0000-0000000000a3', 'Coleta 29'),
  ('29000000-0000-0000-0000-0000000000b2', '29000000-0000-0000-0000-0000000000a4', 'Coleta 29B');
insert into public.urb_fotos (id, sessao_id, checksum, capturada_em, lat, lng, status) values
  ('29000000-0000-0000-0000-0000000000f1', '29000000-0000-0000-0000-0000000000b1', 'c1', '2026-12-01 10:00:00-04', -10.64000, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f2', '29000000-0000-0000-0000-0000000000b1', 'c2', '2026-12-01 10:00:05-04', -10.63993, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f3', '29000000-0000-0000-0000-0000000000b1', 'c3', '2026-12-01 10:01:00-04', -10.63910, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f4', '29000000-0000-0000-0000-0000000000b1', 'c4', '2026-12-01 10:02:00-04', null, null, 'processada'),
  ('29000000-0000-0000-0000-0000000000f5', '29000000-0000-0000-0000-0000000000b1', 'c5', '2026-12-01 10:03:00-04', -10.63800, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f6', '29000000-0000-0000-0000-0000000000b1', 'c6', '2026-12-02 10:00:00-04', -10.64000, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f7', '29000000-0000-0000-0000-0000000000b1', 'c7', '2026-12-01 10:04:00-04', -10.63700, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f8', '29000000-0000-0000-0000-0000000000b1', 'c8', '2026-12-03 10:00:00-04', -10.63700, -51.57000, 'processada'),
  ('29000000-0000-0000-0000-0000000000f9', '29000000-0000-0000-0000-0000000000b1', 'c9', '2026-12-04 10:00:00-04', -10.63907, -51.57000, 'processada');

-- A cópia da estrutura vem sem dados: garante a categoria usada aqui.
insert into public.urb_categorias (codigo, nome, descricao, grupo, prioridade_padrao, detectavel_por_ia)
  values ('buraco', 'Buraco no asfalto', 'Cavidade no pavimento', 'vias', 80, true) on conflict do nothing;
insert into public.urb_deteccoes (id, foto_id, categoria_id, confianca, caixa) values
  ('29000000-0000-0000-0000-0000000000d1', '29000000-0000-0000-0000-0000000000f1', (select id from public.urb_categorias where codigo = 'buraco'), 0.90, '{"x":0.4,"y":0.5,"w":0.2,"h":0.1}'),
  ('29000000-0000-0000-0000-0000000000d2', '29000000-0000-0000-0000-0000000000f2', (select id from public.urb_categorias where codigo = 'buraco'), 0.70, '{"x":0.4,"y":0.5,"w":0.3,"h":0.2}'),
  ('29000000-0000-0000-0000-0000000000d3', '29000000-0000-0000-0000-0000000000f3', (select id from public.urb_categorias where codigo = 'buraco'), 0.85, null),
  ('29000000-0000-0000-0000-0000000000d4', '29000000-0000-0000-0000-0000000000f4', (select id from public.urb_categorias where codigo = 'buraco'), 0.80, null),
  ('29000000-0000-0000-0000-0000000000d5', '29000000-0000-0000-0000-0000000000f5', (select id from public.urb_categorias where codigo = 'buraco'), 0.20, null),
  ('29000000-0000-0000-0000-0000000000d7', '29000000-0000-0000-0000-0000000000f7', (select id from public.urb_categorias where codigo = 'buraco'), 0.95, null);

-- ── Processamento (service_role) ──
select isnt(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d1'), null, 'detecção cria a ocorrência');
select is(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d2'),
  (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'),
  'mesmo buraco a 8 m vira a MESMA ocorrência (sem duplicar)');
select is((select deteccoes from public.urb_ocorrencias where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1')), 2,
  'a ocorrência soma as duas detecções');
select isnt(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d3'),
  (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'),
  'buraco a 100 m é outra ocorrência');
select is(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d3'),
  (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d3'),
  'processar de novo a mesma detecção não duplica');
select isnt(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d4'), null, 'foto sem GPS também gera ocorrência');
select is((select localizacao_pendente from public.urb_ocorrencias where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d4')), true,
  'foto sem GPS: localização pendente, sem coordenadas inventadas');
select is(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d5'), null,
  'confiança abaixo do mínimo não cria ocorrência');
select ok((select prioridade between 0 and 100 and prioridade_motivo is not null from public.urb_ocorrencias
            where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1')),
  'prioridade de 0 a 100 com o motivo escrito');
select is((select status_validacao || '/' || status_operacional from public.urb_ocorrencias
            where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1')), 'aguardando/detectada',
  'a IA nunca confirma nem abre ordem sozinha');
select isnt(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d7'), null, 'quarta ocorrência (para o teste de passagem)');

-- ── Motorista 29 ──
select set_config('request.jwt.claims', '{"sub":"29000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ insert into public.urb_sessoes (criada_por, veiculo) values ('29000000-0000-0000-0000-0000000000a3', 'Coleta 29') $$, 'motorista abre a própria sessão');
select throws_ok($$ insert into public.urb_sessoes (criada_por, veiculo) values ('29000000-0000-0000-0000-0000000000a4', 'Coleta X') $$,
  '42501', null, 'motorista NÃO abre sessão em nome de outro');
select lives_ok($$ insert into public.urb_fotos (sessao_id, checksum, capturada_em, lat, lng) values ('29000000-0000-0000-0000-0000000000b1', 'novo1', now(), -10.6, -51.5) $$,
  'motorista envia foto na própria sessão');
select throws_ok($$ insert into public.urb_fotos (sessao_id, checksum, capturada_em) values ('29000000-0000-0000-0000-0000000000b2', 'novo2', now()) $$,
  '42501', null, 'motorista NÃO envia foto na sessão de outro');
select is((select count(*)::int from public.urb_ocorrencias), 0, 'motorista NÃO vê ocorrências');
select is((select count(*)::int from public.urb_categorias), 0, 'motorista NÃO vê o cadastro de categorias');
select throws_ok($$ select public.urb_validar_ocorrencia('29000000-0000-0000-0000-000000000001', 'confirmar') $$,
  '42501', null, 'motorista NÃO valida');
select throws_ok($$ select public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d1') $$,
  '42501', null, 'só o processador (service_role) consolida detecções');
reset role;

-- ── Operador de outra secretaria ──
select set_config('urb.oc1', (select ocorrencia_id::text from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'), true);
select set_config('request.jwt.claims', '{"sub":"29000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.urb_ocorrencias), 0, 'operador de OUTRA secretaria não vê as ocorrências');
select throws_ok($$ select public.urb_validar_ocorrencia(current_setting('urb.oc1')::uuid, 'confirmar') $$,
  '42501', null, 'operador de OUTRA secretaria não valida (nem pela função)');
reset role;

-- ── Operador 29 ──
select set_config('request.jwt.claims', '{"sub":"29000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.urb_ocorrencias where deteccoes >= 1), 4, 'operador vê as ocorrências');
select throws_ok($$ select public.urb_validar_ocorrencia((select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d3'), 'rejeitar') $$,
  '23514', null, 'rejeitar exige o motivo');
select lives_ok($$ select public.urb_validar_ocorrencia((select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d3'), 'rejeitar', null, null, 'sombra de árvore') $$,
  'rejeitar com motivo funciona');
select lives_ok($$ select public.urb_validar_ocorrencia((select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'), 'confirmar', null, 90) $$,
  'confirmar com prioridade ajustada');
select throws_ok($$ select public.urb_abrir_ordem((select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d3'), 'tapa-buraco') $$,
  '23514', null, 'ocorrência rejeitada NÃO gera ordem');
select lives_ok($$ select public.urb_abrir_ordem((select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'), 'tapa-buraco', 'Av. teste', 'Equipe A', 'Obras', '2026-12-30') $$,
  'ocorrência confirmada gera ordem');
select throws_ok($$ select public.urb_abrir_ordem((select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'), 'tapa-buraco') $$,
  '23505', null, 'só uma ordem ativa por ocorrência');
select throws_ok($$ select public.urb_atualizar_ordem((select id from public.urb_ordens limit 1), 'resolvida') $$,
  '23514', null, 'a ordem não pula etapas');
select lives_ok($$
  select public.urb_atualizar_ordem((select id from public.urb_ordens limit 1), 'em_execucao');
  select public.urb_atualizar_ordem((select id from public.urb_ordens limit 1), 'aguardando_conferencia');
  select public.urb_atualizar_ordem((select id from public.urb_ordens limit 1), 'resolvida') $$,
  'ordem segue até resolvida');
select is((select status_operacional from public.urb_ocorrencias where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1')),
  'resolvida', 'a ocorrência acompanha a ordem');
update public.urb_categorias set nome = 'X' where codigo = 'buraco';
select is((select nome from public.urb_categorias where codigo = 'buraco'), 'Buraco no asfalto', 'operador NÃO altera o cadastro de categorias');
reset role;

-- ── Depois da resolução (processador) ──
insert into public.urb_deteccoes (id, foto_id, categoria_id, confianca) values
  ('29000000-0000-0000-0000-0000000000d6', '29000000-0000-0000-0000-0000000000f6', (select id from public.urb_categorias where codigo = 'buraco'), 0.90),
  ('29000000-0000-0000-0000-0000000000d9', '29000000-0000-0000-0000-0000000000f9', (select id from public.urb_categorias where codigo = 'buraco'), 0.90);
select isnt(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d6'), null, 'problema que volta no mesmo ponto gera nova ocorrência');
select is((select reincidencia_de from public.urb_ocorrencias where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d6')),
  (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d1'),
  'a nova ocorrência fica ligada à anterior (reincidência)');
select is(public.urb_consolidar_deteccao('29000000-0000-0000-0000-0000000000d9'),
  (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d3'),
  'falso positivo já rejeitado não reabre: a nova detecção entra na mesma ocorrência');

-- passagem seguinte sem o problema (ocorrência confirmada no ponto da foto f7)
update public.urb_ocorrencias set status_validacao = 'confirmada'
 where id = (select ocorrencia_id from public.urb_deteccoes where id = '29000000-0000-0000-0000-0000000000d7');
select is(public.urb_registrar_passagem('29000000-0000-0000-0000-0000000000f8'), 1,
  'rua fotografada de novo sem o problema: sugere o reparo (antes/depois)');

select * from finish();
rollback;
