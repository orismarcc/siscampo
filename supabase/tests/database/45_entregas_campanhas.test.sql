-- Entregas: números dos lotes, lista em partes e gravação de uma vez só (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(52);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text);
insert into gente values ('pleno', '45000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor'), ('coord', '45000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador'),
  ('mot', '45000000-0000-0000-0000-0000000000c1', 'motorista', null), ('oper', '45000000-0000-0000-0000-0000000000c2', 'operator', null);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '45@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '45@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, true from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.u(_g int, _n int) returns uuid language sql immutable as $$ select ('45000000-0000-0000-000' || _g || '-' || lpad(_n::text, 12, '0'))::uuid $$;
create function pg_temp.lote(_n int, _k text) returns text language sql as $$ select case when jsonb_typeof(x->_k) = 'number' then trim_scale((x->>_k)::numeric)::text else x->>_k end from jsonb_array_elements(public.entregas_painel()->'lotes') x where x->>'id' = pg_temp.u(4, _n)::text $$;
create function pg_temp.r(_f jsonb default '{}', _lim int default null) returns jsonb language sql as $$ select public.entregas_lista('{"assentamento":"45000000-0000-0000-0001-000000000001"}'::jsonb || _f, _lim) $$;
create function pg_temp.quem(_f jsonb default '{}', _lim int default null) returns text language sql as $$ select string_agg(right(x->>'produtor_id', 1) || case when (x->>'feita')::boolean then '' else '?' end, ' ' order by n) from jsonb_array_elements(pg_temp.r(_f, _lim)->'itens') with ordinality t(x, n) $$;
-- Um pedido de gravação: quem, tipo, lotes e o resto.
create function pg_temp.e(_p int, _t int, _itens jsonb, _x jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('produtor', pg_temp.u(3, _p), 'tipo', pg_temp.u(2, _t)) || case when _itens is null then '{}' else jsonb_build_object('itens', _itens) end || _x $$;
create function pg_temp.i(_l int, _q numeric) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('lote', pg_temp.u(4, _l), 'q', _q)) $$;
create function pg_temp.d(_p int, _l int) returns uuid language sql as $$ select d.id from public.deliveries d join public.delivery_items i on i.delivery_id = d.id where d.producer_id = pg_temp.u(3, _p) and i.lot_id = pg_temp.u(4, _l) $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) values (pg_temp.u(1, 1), 'PA 45'), (pg_temp.u(1, 2), 'PA 45 B');
insert into public.demand_types (id, name, category) values (pg_temp.u(2, 1), 'Mudas 45', 'entregas'), (pg_temp.u(2, 2), 'Alevinos 45', 'entregas'), (pg_temp.u(2, 3), 'Grade 45', 'patrulha_mecanizada');
insert into public.producers (id, name, cpf, phone, settlement_id) values (pg_temp.u(3, 1), 'CÉLIA CINCO', '52998224725', '(66) 94545-0001', pg_temp.u(1, 1)), (pg_temp.u(3, 2), 'ANA CINCO', '11144477735', null, pg_temp.u(1, 1)),
  (pg_temp.u(3, 3), 'BENTO CINCO', '39053344705', null, pg_temp.u(1, 1)), (pg_temp.u(3, 4), 'DAVI CINCO', '15350946056', null, pg_temp.u(1, 1));
insert into public.delivery_lots (id, demand_type_id, name, initial_quantity, unit, lot_date) values (pg_temp.u(4, 1), pg_temp.u(2, 1), 'Mudas um', 100, 'unidade', '2001-03-01'), (pg_temp.u(4, 2), pg_temp.u(2, 1), 'Mudas dois', 50, 'unidade', '2001-04-01'), (pg_temp.u(4, 3), pg_temp.u(2, 2), 'Peixes', 1000, 'unidade', '2001-05-01');
insert into public.services (producer_id, demand_type_id, settlement_id, scheduled_date, status, completed_at) values (pg_temp.u(3, 4), pg_temp.u(2, 3), pg_temp.u(1, 1), '2001-06-01', 'completed', '2001-06-01 15:00+00');

-- Quem pode.
select ok(not has_function_privilege('anon', 'public.' || f, 'execute'), 'sem login não usa ' || f) from unnest(array['entregas_painel(integer,text)', 'entregas_do_lote(uuid,text)', 'entregas_lista(jsonb,integer,text)', 'salvar_entregas(jsonb)']) f;
select pg_temp.sou('mot'); set local role authenticated;
select throws_ok($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, null, '{"quantidade":5}')))$$, null, null, 'motorista não grava');
reset role; select pg_temp.sou('oper'); set local role authenticated;
select throws_ok($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, null, '{"quantidade":5}')))$$, null, null, 'operador não grava');
reset role;
select is((select count(*)::int from public.deliveries where producer_id = pg_temp.u(3, 1)), 0, 'e nada ficou gravado');

-- Gravar várias de uma vez, como Coordenador.
select pg_temp.sou('coord'); set local role authenticated;
select is(array_length(public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, pg_temp.i(1, 30), '{"dia":"2001-03-10","notas":"  oi "}'), pg_temp.e(1, 2, pg_temp.i(3, 400), '{"dia":"2001-05-10"}'))), 1), 2, 'duas entregas para a mesma pessoa');
select lives_ok($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(2, 1, pg_temp.i(1, 10), '{"dia":"2001-03-31"}'), pg_temp.e(3, 1, pg_temp.i(1, 20), '{"inicio":"2001-08-11"}')))$$, 'uma feita e uma marcada');
select is((select notes || trim_scale(quantity) || settlement_id || (completed_at at time zone 'America/Cuiaba')::date from public.deliveries where id = pg_temp.d(1, 1)), 'oi30' || pg_temp.u(1, 1) || '2001-03-10', 'guarda observação, soma, lugar e dia');
select is((select created_by from public.deliveries where id = pg_temp.d(1, 1)), '45000000-0000-0000-0000-0000000000a2'::uuid, 'e quem cadastrou');

-- Os números do lote.
select is(pg_temp.lote(1, 'entregue') || '/' || pg_temp.lote(1, 'reservado') || '/' || pg_temp.lote(1, 'restante'), '40/20/40', 'entregue, reservado e o que resta');
select is(pg_temp.lote(1, 'receberam') || '/' || pg_temp.lote(1, 'esperam'), '2/1', 'quem recebeu e quem espera');
select is(pg_temp.lote(1, 'primeira') || ' ' || pg_temp.lote(1, 'ultima') || ' ' || pg_temp.lote(1, 'mais_antiga'), '2001-03-10 2001-03-31 2001-08-11', 'as datas');
select is(pg_temp.lote(2, 'restante') || pg_temp.lote(2, 'receberam'), '500', 'lote sem entrega aparece inteiro');
select is(public.entregas_do_lote(pg_temp.u(4, 1))->'dias', '[{"dia":"2001-03-10","n":1,"q":30},{"dia":"2001-03-31","n":1,"q":10}]'::jsonb, 'saída por dia, só o que foi entregue');
select is(public.entregas_do_lote(pg_temp.u(4, 1))->'pessoas', '[{"q":10,"n":1},{"q":30,"n":1}]'::jsonb, 'quanto cada um levou');
select is((public.entregas_do_lote(pg_temp.u(4, 1))->'lugares'->0->>'q')::numeric, 40::numeric, 'para onde foi');
-- 2001 só tem os dados deste teste.
select is(public.entregas_painel(2001)->'vezes', '[{"lotes":1,"pessoas":1},{"lotes":2,"pessoas":1}]'::jsonb, 'quantos lotes cada pessoa recebeu');
select is((public.entregas_painel(2001)->'alcance') - 'todos', '{"entrega":2,"servico":1}'::jsonb, 'quem recebeu entrega e quem só teve serviço');
select is((select jsonb_agg(x->'n') from jsonb_array_elements(public.entregas_painel(2001)->'tipos') x), '[2, 1]'::jsonb, 'por tipo');
select is((select (x->>'receberam') || '/' || (x->>'todos') from jsonb_array_elements(public.entregas_painel(2001)->'lugares') x where x->>'id' = pg_temp.u(1, 1)::text), '2/4', 'alcance no assentamento');
select is((select sum((x->>'n')::int)::int from jsonb_array_elements(public.entregas_painel(1999)->'meses') x where x->>'ano' = '2001'), 3, 'o gráfico por mês traz todos os anos');

-- A lista.
select is(pg_temp.quem(), '3? 1 2 1', 'o que falta primeiro, depois o mais recente');
select is(pg_temp.quem('{}', 2), '3? 1', 'vem só a parte pedida');
select is(pg_temp.r('{}', 2) - 'itens', '{"total":4,"faltam":1,"pessoas":3}'::jsonb, 'mas os totais são de todos');
select is(pg_temp.quem('{"situacao":"entregue"}'), '1 2 1', 'só as feitas');
select is(pg_temp.quem('{"ano":"2001","mes":"3"}'), '2 1', 'março');
select is(pg_temp.quem('{"ordem":"nome"}'), '2 3? 1 1', 'por nome');
select is(pg_temp.quem(jsonb_build_object('lote', pg_temp.u(4, 1), 'ordem', 'maiores')), '1 3? 2', 'maiores do lote');
select is(pg_temp.quem('{"busca":"celia"}'), '1 1', 'nome sem acento');
select is(pg_temp.quem('{"busca":"111.444"}'), '2', 'CPF com pontos');
select is(pg_temp.quem('{"busca":"945450001"}'), '1 1', 'telefone');
select is(pg_temp.quem('{"busca":"%"}'), null, 'símbolo não vira curinga');
select is(pg_temp.quem('{"so":"repetiram"}'), '1 1', 'quem recebeu mais de uma vez');
select is(pg_temp.quem('{"so":"sem_termo"}'), '1 2 1', 'feitas sem termo');
select is(pg_temp.quem('{"lote":"nenhum"}'), null, 'nenhuma sem lote');

-- Tudo ou nada.
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(4, 1, pg_temp.i(1, 5)), pg_temp.e(4, 2, pg_temp.i(3, 9999))))$$, '%Estoque insuficiente%', 'acima do estoque é recusado');
select is(pg_temp.quem(jsonb_build_object('produtor', pg_temp.u(3, 4))), null, 'e a primeira, que cabia, também não entra');
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, pg_temp.i(1, 1))))$$, 'Entrega: este produtor já está no lote%', 'a mesma pessoa não entra duas vezes no lote');
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(4, 2, pg_temp.i(1, 1))))$$, 'Entrega: o lote escolhido não é deste tipo%', 'lote de outro tipo');
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(4, 1, pg_temp.i(1, 0))))$$, 'Entrega: informe a quantidade%', 'quantidade zero');
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(4, 1, null)))$$, 'Entrega: informe a quantidade%', 'sem quantidade');

-- Editar sem perder os lotes.
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, '[]', jsonb_build_object('id', pg_temp.d(1, 1), 'quantidade', 30))))$$, 'Entrega: escolha o lote%', 'tela sem os lotes carregados não apaga o lote');
select lives_ok($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, null, jsonb_build_object('id', pg_temp.d(1, 1), 'notas', 'novo'))))$$, 'sem falar de lotes, só muda o resto');
select is((select d.notes || trim_scale(i.quantity) || d.status || (d.completed_at at time zone 'America/Cuiaba')::date from public.deliveries d join public.delivery_items i on i.delivery_id = d.id where d.id = pg_temp.d(1, 1)), 'novo30completed2001-03-10', 'o lote, a situação e o dia continuam');
select lives_ok($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, pg_temp.i(1, 70), jsonb_build_object('id', pg_temp.d(1, 1)))))$$, 'pode usar o que já era dela mais o que resta');
select is(pg_temp.lote(1, 'restante'), '0', 'e o estoque acompanha');
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, pg_temp.i(1, 71), jsonb_build_object('id', pg_temp.d(1, 1)))))$$, '%Estoque insuficiente%', 'uma a mais já não cabe');
select lives_ok($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, pg_temp.i(2, 50), jsonb_build_object('id', pg_temp.d(1, 1)))))$$, 'troca de lote');
select is(pg_temp.lote(1, 'restante') || '/' || pg_temp.lote(2, 'restante'), '70/0', 'devolve para um e tira do outro');
select throws_like($$select public.salvar_entregas(jsonb_build_array(pg_temp.e(1, 1, null, '{"id":"45000000-0000-0000-0009-000000000009"}')))$$, 'Entrega: ela não existe mais%', 'entrega excluída por outra pessoa');
reset role;

select * from finish();
rollback;
