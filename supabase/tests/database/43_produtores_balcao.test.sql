-- Produtores: situação de cada um, para onde distribui e proteção do histórico (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text);
insert into gente values ('pleno', '43000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor'), ('coord', '43000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador'),
  ('mot', '43000000-0000-0000-0000-0000000000c1', 'motorista', null);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '43@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '43@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, true from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.r(_f jsonb default '{}', _lim int default null) returns jsonb language sql as $$ select public.produtores_balcao('{"assentamento":"43000000-0000-0000-0001-000000000001"}'::jsonb || _f, _lim) $$;
create function pg_temp.quem(_f jsonb default '{}', _lim int default null) returns text language sql as $$ select string_agg(right(x->>'id', 1), '' order by n) from jsonb_array_elements(pg_temp.r(_f, _lim)->'itens') with ordinality t(x, n) $$;
create function pg_temp.p(_n int) returns jsonb language sql as $$ select x from jsonb_array_elements(pg_temp.r()->'itens') x where right(x->>'id', 1) = _n::text $$;
grant select on gente to authenticated;

insert into public.settlements (id, name) values ('43000000-0000-0000-0001-000000000001', 'PA 43');
insert into public.demand_types (id, name, category) values ('43000000-0000-0000-0002-000000000001', 'Grade 43', 'patrulha_mecanizada'), ('43000000-0000-0000-0002-000000000002', 'PC 43', 'patrulha_mecanizada'), ('43000000-0000-0000-0002-000000000003', 'Mudas 43', 'entregas');
insert into public.producers (id, name, cpf, phone, settlement_id, created_at) values
  ('43000000-0000-0000-0003-000000000001', 'CÉLIA QUARENTA', '52998224725', '(66) 94343-0001', '43000000-0000-0000-0001-000000000001', now() - interval '5 days'),
  ('43000000-0000-0000-0003-000000000002', 'ANA CÉLIA QUARENTA', '11144477735', '  ', '43000000-0000-0000-0001-000000000001', now() - interval '1 day'),
  ('43000000-0000-0000-0003-000000000003', 'BENTO QUARENTA', '39053344705', null, '43000000-0000-0000-0001-000000000001', now() - interval '3 days'),
  ('43000000-0000-0000-0003-000000000004', 'DAVI QUARENTA', '15350946056', null, '43000000-0000-0000-0001-000000000001', now() - interval '4 days');
-- 1: em execução, na espera e finalizado neste ano. 2: finalizado no ano passado. 3: só entrega. 4: nada.
insert into public.services (producer_id, demand_type_id, settlement_id, scheduled_date, status, completed_at)
select ('43000000-0000-0000-0003-00000000000' || p)::uuid, ('43000000-0000-0000-0002-00000000000' || t)::uuid, '43000000-0000-0000-0001-000000000001', current_date - d, st, fim
  from (values (1, 1, 90, 'pending', null::timestamptz), (1, 2, 2, 'in_progress', null), (1, 1, 1, 'completed', now()), (1, 1, 1, 'cancelled', null),
    -- 1º de janeiro às 2h em Londres ainda é o ano anterior aqui.
    (2, 1, 400, 'completed', (date_trunc('year', now() at time zone 'America/Cuiaba') + interval '-2 hours') at time zone 'America/Cuiaba')) v(p, t, d, st, fim);
insert into public.deliveries (producer_id, demand_type_id, settlement_id, quantity, status, completed_at)
values ('43000000-0000-0000-0003-000000000003', '43000000-0000-0000-0002-000000000003', '43000000-0000-0000-0001-000000000001', 5, 'completed', now());

select ok(not has_function_privilege('anon', 'public.produtores_balcao(jsonb,integer,text)', 'execute'), 'sem login não consulta');
select ok(has_column_privilege('authenticated', 'public.producers', 'distribui', 'select') and has_column_privilege('authenticated', 'public.producers', 'distribui_outro', 'select'), 'com login lê para onde distribui');
select ok(not has_column_privilege('anon', 'public.producers', 'distribui', 'select'), 'sem login não lê');
select ok(not has_column_privilege('authenticated', 'public.producers', 'cpf', 'select') and not has_column_privilege('authenticated', 'public.producers', 'cpf_encrypted', 'select'), 'o CPF continua bloqueado');
select pg_temp.sou('mot'); set local role authenticated;
select is((public.produtores_balcao()->'quadros'->>'todos')::int, 0, 'motorista não vê produtor nenhum');
reset role; select pg_temp.sou('pleno'); set local role authenticated;
select is(pg_temp.r()->'quadros', '{"todos": 4, "esperando": 1, "no_ano": 1, "nunca": 1}'::jsonb, 'os quadros do alto');
select is(pg_temp.quem(), '2314', 'ordem alfabética');
select is(pg_temp.quem('{}', 2), '23', 'vem só o que foi pedido');
select is((pg_temp.r('{}', 2)->>'total')::int, 4, 'mas o total é de todos');
select is(pg_temp.quem('{"quadro":"esperando"}'), '1', 'esperando');
select is(pg_temp.quem('{"quadro":"no_ano"}'), '1', 'atendido no ano: quem espera de novo também conta');
select is(pg_temp.quem('{"quadro":"nunca"}'), '4', 'nunca atendido: sem serviço e sem entrega');
select is(pg_temp.r('{"quadro":"nunca"}')->'quadros'->>'todos', '4', 'escolher um quadro não muda os outros números');
select is(pg_temp.p(1)->'aberto', '{"estado": "in_progress", "servico": "PC 43"}'::jsonb, 'mostra primeiro o que está em execução');
select is(pg_temp.p(1)->>'abertos', '2', 'cancelado e finalizado não contam como espera');
select is((pg_temp.p(2)->>'ultimo_ano')::int, extract(year from now() at time zone 'America/Cuiaba')::int - 1, 'o ano é o do horário daqui');
select is(pg_temp.p(2)->>'telefone', null, 'telefone só com espaços conta como vazio');
select is(pg_temp.p(3)->>'entrega', 'true', 'recebeu entrega');
select is(pg_temp.p(3)->>'sem_historico', 'false', 'entrega é histórico');
select is(pg_temp.p(4)->>'sem_historico', 'true', 'este não tem nada');
select is(pg_temp.quem('{"busca":"celia"}'), '12', 'quem começa com o que foi digitado vem primeiro, sem acento');
select is(pg_temp.quem('{"busca":"111.444"}'), '2', 'busca por CPF com pontos');
select is(pg_temp.quem('{"busca":"943430001"}'), '1', 'busca por telefone');
select is(pg_temp.quem('{"busca":"%"}'), null, 'símbolo na busca não vira curinga');
select is(pg_temp.quem('{"ordem":"novos"}'), '2341', 'cadastrados por último');
select is(pg_temp.quem('{"ids":["43000000-0000-0000-0003-000000000004","43000000-0000-0000-0003-000000000001"]}'), '41', 'abertos por último, na ordem pedida');
select is(pg_temp.quem('{"ids":[]}'), null, 'nenhum aberto ainda');

select lives_ok($$update public.producers set distribui = array['feiras','outro'], distribui_outro = 'Laticínio' where id = '43000000-0000-0000-0003-000000000004'$$, 'guarda para onde distribui');
select is(pg_temp.quem('{"distribui":"feiras"}'), '4', 'e a lista filtra por isso');
select throws_ok($$update public.producers set distribui = array['bar'] where id = '43000000-0000-0000-0003-000000000004'$$, '23514', null, 'destino que não existe é recusado');
select throws_ok($$update public.producers set distribui = '{}' where id = '43000000-0000-0000-0003-000000000004'$$, '23514', null, 'nenhum marcado fica vazio de verdade');
select throws_ok($$update public.producers set distribui = array['feiras'] where id = '43000000-0000-0000-0003-000000000004'$$, '23514', null, 'complemento só com "outro" marcado');

select throws_ok($$delete from public.producers where id = '43000000-0000-0000-0003-000000000001'$$, '23503', null, 'quem tem atendimento não é excluído');
select throws_ok($$delete from public.producers where id = '43000000-0000-0000-0003-000000000003'$$, '23503', null, 'nem quem tem entrega');
select is((select count(*) from public.services where producer_id = '43000000-0000-0000-0003-000000000001'), 4::bigint, 'e nada do histórico se perde');

-- Unificar leva o destino junto e desfazer devolve.
select lives_ok($$select public.unificar_produtores('43000000-0000-0000-0003-000000000001', '43000000-0000-0000-0003-000000000004')$$, 'unificar continua funcionando');
select is((select distribui_outro from public.producers where id = '43000000-0000-0000-0003-000000000001'), 'Laticínio', 'o principal recebe o que não tinha');
select lives_ok($$select public.desfazer_unificacao((select id from public.backup_unificacao_produtores where manter_id = '43000000-0000-0000-0003-000000000001'))$$, 'desfazer também');
select is((select distribui from public.producers where id = '43000000-0000-0000-0003-000000000001'), null, 'o principal volta como era');
select is((select distribui from public.producers where id = '43000000-0000-0000-0003-000000000004'), array['feiras', 'outro'], 'e o outro cadastro também');

reset role; select pg_temp.sou('coord'); set local role authenticated;
select throws_ok($$delete from public.producers where id = '43000000-0000-0000-0003-000000000004'$$, '23514', null, 'Coordenador não exclui');
reset role; select pg_temp.sou('pleno'); set local role authenticated;
select lives_ok($$delete from public.producers where id = '43000000-0000-0000-0003-000000000004'$$, 'sem histórico, pode ser excluído');
reset role;
select * from finish();
rollback;
