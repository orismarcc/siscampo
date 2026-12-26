-- Tela de DAMs, combustível pago no posto e devoluções (dados fictícios).
begin;
create extension if not exists pgtap with schema extensions;
select plan(56);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
insert into auth.users (id, instance_id, aud, role, email) select ('37000000-0000-0000-0000-0000000000' || q)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '37@teste.local' from unnest(array['a1', 'a2', 'a3', 'b1']) q;
insert into public.profiles (id, name, email) select id, split_part(email, '@', 1), email from auth.users where id::text like '37000000-%' on conflict (id) do nothing;
update public.profiles set job_title = case right(id::text, 2) when 'a1' then 'Diretor de Campo' when 'a2' then 'Coordenador' when 'a3' then 'Assistente de Campo' end where id::text like '37000000-%';
delete from public.user_roles where user_id::text like '37000000-%';
insert into public.user_roles (user_id, role, is_active) select id, (case when right(id::text, 2) = 'b1' then 'operator' else 'admin' end)::public.app_role, true from auth.users where id::text like '37000000-%';
insert into public.settlements (id, name) values ('37000000-0000-0000-0001-000000000001', 'PA 37');
insert into public.demand_types (id, name, category) values ('37000000-0000-0000-0002-000000000001', 'PC 37', 'patrulha_mecanizada'), ('37000000-0000-0000-0002-000000000002', 'Visita 37', 'assistencia_tecnica');
insert into public.producers (id, name, cpf, settlement_id) values ('37000000-0000-0000-0003-000000000001', 'Ágata Trinta', '52998224725', '37000000-0000-0000-0001-000000000001'), ('37000000-0000-0000-0003-000000000002', 'Bruno Sete', '11144477735', '37000000-0000-0000-0001-000000000001');
create function pg_temp.s(_n int) returns uuid language sql as $$ select ('37000000-0000-0000-0004-0000000000' || lpad(_n::text, 2, '0'))::uuid $$;
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, dam_issued, dam_issued_at, dam_paid, dam_paid_at, dam_value, comunicado_emitido, comunicado_em)
select pg_temp.s(n), ('37000000-0000-0000-0003-00000000000' || p)::uuid, ('37000000-0000-0000-0002-00000000000' || t)::uuid, '37000000-0000-0000-0001-000000000001', '2035-01-10', st,
       case when n = 9 then '37000000-0000-0000-0000-0000000000b1'::uuid end, pg or em is not null, em::date, pg, pgem::date, v, com is not null, com::date
  from (values (1, 1, 1, 'completed', true,  '2035-03-10', 100.50, null, null),          -- pago em março
               (2, 2, 1, 'pending',   true,  '2035-03-31', 200,    '2035-03-01', null),  -- pago em março
               (3, 1, 1, 'cancelled', true,  '2035-04-02', 300,    '2035-03-01', null),  -- pago em abril e cancelado
               (4, 2, 1, 'completed', false, null,         400,    '2035-02-01', null),  -- feito e não pago
               (5, 1, 1, 'pending',   false, null,         500,    '2035-01-15', null),  -- comunicado, ainda não feito
               (6, 2, 1, 'pending',   false, null,         null,   null, '2035-01-20'),  -- só emitida
               (7, 1, 1, 'cancelled', false, null,         700,    '2035-01-15', null),  -- cancelado sem pagar: não se cobra
               (8, 2, 1, 'completed', false, null,         null,   null, null),          -- nada registrado
               (9, 1, 1, 'pending',   false, null,         null,   null, null),
               (10, 1, 2, 'pending',  false, null,         null,   null, null)) x(n, p, t, st, pg, pgem, v, com, em);
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', '37000000-0000-0000-0000-0000000000' || _q, 'role', 'authenticated')::text, true) $$;
create function pg_temp.r() returns jsonb language sql as $$ select public.dams_resumo(2035, 'UTC') $$;
create function pg_temp.ids(_l text, _ano int default null, _mes int default null, _busca text default '') returns text language sql as $$
  select string_agg((right(x->>'id', 2))::int::text, ',' order by n) from jsonb_array_elements(public.dams_lista(_l, _ano, _mes, _busca, 1000, 0, 'UTC')->'itens') with ordinality t(x, n) where x->>'id' like '37000000-%' $$;

select ok(not has_function_privilege('anon', 'public.dams_resumo(integer, text)', 'execute') and not has_function_privilege('anon', 'public.dams_lista(text, integer, integer, text, integer, integer, text)', 'execute')
  and not has_function_privilege('anon', 'public.dams_movimentos(text)', 'execute'), 'sem login não chama');
-- Quem não cuida de DAM não recebe nada
select pg_temp.sou('a2'); set local role authenticated;
select is(pg_temp.ids('pagos'), null, 'coordenador não vê os pagos');
select is((pg_temp.r()->'receber'->>'total')::int, 0, 'coordenador não vê os totais');
reset role; select pg_temp.sou('b1'); set local role authenticated;
select is(pg_temp.ids('receber'), null, 'operador não vê');
reset role;

select pg_temp.sou('a1'); set local role authenticated;
select is(pg_temp.r()->'meses'->2, '{"pago":300.50,"total":2,"devolvido":0,"devolucoes":0}'::jsonb, 'março soma os dois pagos');
select is(pg_temp.r()->'meses'->3, '{"pago":300,"total":1,"devolvido":0,"devolucoes":0}'::jsonb, 'cancelado que pagou continua no mês em que pagou');
select is(pg_temp.ids('pagos', 2035, 3), '2,1', 'pagos do mês, os mais novos primeiro');
select is(pg_temp.ids('pagos', null, null, 'agata'), '3,1', 'busca em todos os meses, sem acento');
select is(pg_temp.ids('pagos', null, null, '529.982'), '3,1', 'busca por CPF');
select is(pg_temp.ids('receber'), '4,5,6', 'a receber: feitos primeiro; cancelado fora');
select is(pg_temp.ids('devolver'), '3', 'cancelado que pagou aparece para devolver');
select is(pg_temp.ids('registrar'), '5,4,6,9,8', 'quem pode registrar pagamento: com comunicado ou DAM primeiro; sem visita técnica');
select is((select x->>'dia' from jsonb_array_elements(public.dams_lista('receber', null, null, 'Bruno', 9, 0, 'UTC')->'itens') x limit 1), '2035-02-01', 'conta desde o comunicado');
select is((public.dams_lista('pagos', 2035, 3, '', 1, 1, 'UTC')->>'total')::int, 2, 'página não muda o total');
select is(jsonb_array_length(public.dams_lista('pagos', 2035, 3, '', 1, 1, 'UTC')->'itens'), 1, 'uma página por vez');

-- Devolução: sai do mês em que foi devolvida, sem apagar o que entrou
update public.services set restituicao_motivo = 'desistencia', restituicao_oficio = '1/2035' where id = pg_temp.s(3);
select is(pg_temp.ids('devolver'), '3', 'com ofício continua esperando');
select throws_ok($$ update public.services set restituicao_motivo = 'outro' where id = pg_temp.s(3) $$, '23514', null, 'motivo desconhecido é recusado');
update public.services set restituicao_status = 'confirmada', restituicao_confirmada_em = '2035-05-06 12:00+00' where id = pg_temp.s(3);
select is(pg_temp.ids('devolver'), null, 'devolvido sai da lista');
select is((pg_temp.r()->'meses'->3->>'pago')::numeric, 300::numeric, 'abril não muda');
select is(pg_temp.r()->'meses'->4, '{"pago":0,"total":0,"devolvido":300,"devolucoes":1}'::jsonb, 'maio mostra a devolução');
select throws_ok($$ update public.services set status = 'pending' where id = pg_temp.s(3) $$, '23514', null, 'devolvido não reabre como pago');
update public.services set restituicao_status = 'pendente' where id = pg_temp.s(3);
select lives_ok($$ update public.services set status = 'pending' where id = pg_temp.s(3) $$, 'desfeita a confirmação, reabre');
update public.services set status = 'cancelled' where id = pg_temp.s(3);

-- Combustível pago no posto: fora das somas, mas conta como pago
create temp table antes as select pg_temp.r() - 'posto' - 'receber' - 'anos' as r, (public.atendimentos_pagina('active', '{"fuso":"UTC"}', 'espera', 1, 0)->'grupos'->>'pagos')::int as pagos;
update public.services set posto_pago_em = current_date - 3, posto_valor = 285.60, posto_comprovante = 'posto/x.jpg' where id in (pg_temp.s(5), pg_temp.s(8));
select is(pg_temp.r() - 'posto' - 'receber' - 'anos', (select r from antes), 'posto não soma nem subtrai nas DAMs');
select is(pg_temp.ids('receber'), '4,6', 'quem pagou no posto não deve mais');
select is(pg_temp.ids('posto'), '5,8', 'posto tem lista própria');
select is(pg_temp.ids('registrar'), '4,6,9', 'já pagou: não aparece para registrar');
select is((public.atendimentos_pagina('active', '{"fuso":"UTC"}', 'espera', 1, 0)->'grupos'->>'pagos')::int, (select pagos + 1 from antes), 'o aberto entra em "Pagaram e esperam"');
select is(public.painel_resumo(2035, 'UTC')->'espera'->>'total', public.atendimentos_pagina('active', '{"fuso":"UTC"}', 'espera', 1, 0)->'grupos'->>'pagos', 'Painel com o mesmo número');
select is((select posto_registrado_por from public.services where id = pg_temp.s(5)), '37000000-0000-0000-0000-0000000000a1'::uuid, 'guarda quem registrou');
update public.services set status = 'cancelled' where id = pg_temp.s(5);
select is((select restituicao_status from public.services where id = pg_temp.s(5)), null, 'cancelado pago no posto não abre devolução');
select throws_ok($$ update public.services set posto_pago_em = '0026-02-19', posto_valor = 1, posto_comprovante = 'x' where id = pg_temp.s(9) $$, '23514', null, 'data absurda é recusada');
select throws_ok($$ update public.services set posto_pago_em = current_date where id = pg_temp.s(9) $$, '23514', null, 'com data e sem valor não grava');
select throws_ok($$ update public.services set posto_comprovante = 'x' where id = pg_temp.s(9) $$, '23514', null, 'comprovante solto não vira pagamento');
select throws_ok($$ update public.services set posto_pago_em = current_date, posto_valor = 0 where id = pg_temp.s(9) $$, '23514', null, 'valor zero não grava');
select throws_ok($$ update public.services set dam_paid = true, dam_paid_at = '0026-02-19' where id = pg_temp.s(9) $$, '23514', null, 'DAM com ano errado é recusada');
reset role;

-- Coordenador: informa, e fica em revisão
select pg_temp.sou('a2'); set local role authenticated;
select lives_ok($$ update public.services set posto_pago_em = current_date, posto_valor = 90, posto_comprovante = 'posto/y.jpg', posto_revisao_em = null where id = pg_temp.s(9) $$, 'coordenador anexa');
select isnt((select posto_revisao_em from public.services where id = pg_temp.s(9)), null, 'mas fica em revisão');
update public.services set posto_revisao_em = null where id = pg_temp.s(9);
select isnt((select posto_revisao_em from public.services where id = pg_temp.s(9)), null, 'não confirma o próprio');
select throws_ok($$ update public.services set posto_valor = 1 where id = pg_temp.s(8) $$, '23514', null, 'não mexe no já confirmado');
reset role; select pg_temp.sou('a3'); set local role authenticated;
update public.services set posto_valor = 5 where id = pg_temp.s(9);
reset role; select pg_temp.sou('b1'); set local role authenticated;
select throws_ok($$ update public.services set posto_valor = 5 where id = pg_temp.s(9) $$, '42501', null, 'operador não mexe');
reset role;
select is((select posto_valor from public.services where id = pg_temp.s(9)), 90::numeric, 'assistente e operador não mudaram nada');
select pg_temp.sou('a1'); set local role authenticated;
select is(pg_temp.ids('confirmar'), '9', 'aparece para confirmar');
update public.services set posto_revisao_em = null where id = pg_temp.s(9);
select is(pg_temp.ids('posto'), '9,5,8', 'confirmado vai para a lista do posto');

-- Pago no posto sem comprovante, e sem ninguém ter anotado o dia nem o valor
create function pg_temp.posto() returns text language sql as $$ select (pg_temp.r()->'posto'->>'total') || '/' || (pg_temp.r()->'posto'->>'sem_comprovante') $$;
create temp table antes2 as select pg_temp.r() - 'posto' - 'receber' - 'anos' as r;
update public.services set posto_comprovante = null where id = pg_temp.s(9);
select is(pg_temp.ids('posto'), '9,5,8', 'com data e valor, o comprovante é opcional');
update public.services set completed_at = '2035-06-10 12:00+00' where id = pg_temp.s(4);
select is(pg_temp.posto(), '0/0', 'nenhum em 2035 ainda');
select lives_ok($$ update public.services set posto_sem_data = true where id = pg_temp.s(4) $$, 'sem data, valor nem comprovante: só a marca');
select is(pg_temp.posto(), '1/1', 'conta no ano em que o serviço foi feito');
select is(pg_temp.ids('posto', 2035), '4', 'e aparece na lista desse ano');
select is((select x->>'dia' from jsonb_array_elements(public.dams_lista('posto', 2035, null, '', 9, 0, 'UTC')->'itens') x limit 1), null, 'sem inventar o dia');
select ok(pg_temp.ids('receber') !~ '4' and pg_temp.ids('registrar') !~ '4', 'já pagou: não se cobra nem se registra de novo');
select is(pg_temp.r() - 'posto' - 'receber' - 'anos', (select r from antes2), 'não mexe em nenhuma soma das DAMs');
reset role; select pg_temp.sou('b1'); set local role authenticated;
select throws_ok($$ update public.services set posto_sem_data = true where id = pg_temp.s(9) $$, '42501', null, 'operador não mexe na marca');
reset role; select pg_temp.sou('a2'); set local role authenticated;
select throws_ok($$ update public.services set posto_sem_data = false where id = pg_temp.s(4) $$, '23514', null, 'coordenador não desfaz o confirmado');
reset role; select pg_temp.sou('a1'); set local role authenticated;
update public.services set posto_pago_em = current_date, posto_valor = 50 where id = pg_temp.s(4);
select is((select posto_sem_data from public.services where id = pg_temp.s(4)), false, 'informou o dia: a marca sai sozinha');
update public.services set posto_pago_em = null, posto_valor = null, posto_sem_data = false where id = pg_temp.s(4);
select ok(pg_temp.ids('receber') ~ '4', 'desfeito, volta a ser cobrado');

-- Data do comunicado
update public.services set comunicado_emitido = true, dam_value = 10 where id = pg_temp.s(10);
select is((select comunicado_em from public.services where id = pg_temp.s(10)), (now() at time zone 'America/Cuiaba')::date, 'comunicado guarda o dia em que foi emitido');
reset role;
select * from finish();
rollback;
