-- Patrimônio em estante: quem vê, cartões, filtros, mudar de lugar e desfazer (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);
create temp table gente (q text primary key, id uuid, papel text, cargo text);
insert into gente values ('pleno', '47000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor'), ('coord', '47000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador'),
  ('assist', '47000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo'), ('oper', '47000000-0000-0000-0000-0000000000b1', 'operator', null);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '47@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '47@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, true from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.u(_g int, _n int) returns uuid language sql immutable as $$ select ('47000000-0000-0000-000' || _g || '-' || lpad(_n::text, 12, '0'))::uuid $$;
-- Os cartões deste teste: nome, quantidade e sem lugar.
create function pg_temp.tela(_f jsonb default '{}') returns text language sql as $$ select string_agg((x->>'nome') || ' ' || (x->>'n') || '/' || (x->>'sem_lugar'), ', ' order by n)
  from jsonb_array_elements(public.patrimonio_estante(_f || '{"busca":"zq47"}')->'cartoes') with ordinality t(x, n) $$;
create function pg_temp.bem(_n int) returns text language sql as $$ select concat_ws('/', coalesce(location, '-'), coalesce(responsible_name, '-'), coalesce(responsible_phone, '-'), coalesce(condition, '-')) from public.patrimony where id = pg_temp.u(1, _n) $$;
create function pg_temp.mudar(_m int, _n int, _dia date, _lugar text, _pessoa text, _estado text) returns jsonb language sql as $$ select public.mudar_bem_de_lugar(pg_temp.u(2, _m), pg_temp.u(1, _n), _dia, _lugar, _pessoa, null, _estado) $$;
create temp table guardado (j jsonb);
grant select on gente to authenticated; grant all on guardado to authenticated;

insert into public.patrimony (id, name, patrimony_number, category, value, current_value, acquisition_date, location, responsible_name, condition, image_url, written_off) values
  (pg_temp.u(1, 1), 'Resfriador ZQ47', 'ZQ47-1', 'Equipamento', 1000, 900, '2020-05-01', 'Galpão', 'Rute Teste', 'bom', null, false),
  (pg_temp.u(1, 2), 'RESFRIADOR zq47 ', 'ZQ47-2', 'Equipamento', 3000, null, '2021-05-01', null, null, null, 'https://exemplo.local/a.jpg', false),
  (pg_temp.u(1, 3), 'Resfriador ZQ47', 'ZQ47-3', 'Outro', null, null, null, '  ', null, 'pessimo', null, false),
  (pg_temp.u(1, 4), 'Cadeira ZQ47', 'ZQ47-4', 'Móvel', 50, null, '2020-01-01', 'Sede', null, 'ruim', null, false),
  (pg_temp.u(1, 5), 'Mesa ZQ47', 'ZQ47-5', 'Móvel', 70, null, '2020-01-01', 'Sede', null, 'ruim', null, true),
  (pg_temp.u(1, 6), 'Banco ZQ47', 'ZQ47-6', null, 90, null, null, 'Sede', null, 'bom', null, false);

-- Quem pode.
select ok(not has_function_privilege('anon', 'public.' || f, 'execute'), 'sem login não usa ' || f) from unnest(array['patrimonio_filtrado(jsonb)', 'patrimonio_estante(jsonb,integer)', 'patrimonio_unidades(jsonb,integer)', 'patrimonio_sugestoes()', 'mudar_bem_de_lugar(uuid,uuid,date,text,text,text,text,text)', 'desfazer_mudanca_do_bem(uuid,jsonb)']) f;
select pg_temp.sou('oper'); set local role authenticated;
select is(public.patrimonio_estante()->'cartoes', '[]'::jsonb, 'operador não vê os bens');
select is((public.patrimonio_estante()->'resumo'->>'valor')::numeric, 0::numeric, 'nem o valor deles');
select is(public.patrimonio_unidades('{}')->'itens', '[]'::jsonb, 'nem por dentro do cartão');
select is(public.patrimonio_sugestoes(), '{"lugares": [], "pessoas": []}'::jsonb, 'nem quem responde por eles');
select throws_like($$select pg_temp.mudar(1, 1, current_date, 'Outro', null, 'bom')$$, '%só o escritório%', 'nem muda de lugar');
reset role; select pg_temp.sou('assist'); set local role authenticated;
select is(pg_temp.tela('{"tipo":"Móvel"}'), 'Cadeira ZQ47 1/0', 'Assistente consulta');
select throws_like($$select pg_temp.mudar(1, 1, current_date, 'Outro', null, 'bom')$$, '%só o escritório%', 'mas não muda');
select throws_like($$select public.desfazer_mudanca_do_bem(pg_temp.u(2, 1), '{}')$$, '%só o escritório%', 'nem desfaz');
reset role; select pg_temp.sou('coord'); set local role authenticated;

-- Os cartões e os filtros.
select is((select string_agg(lower(btrim(x->>'nome')) || ' ' || (x->>'n') || '/' || (x->>'sem_lugar'), ', ' order by n) from jsonb_array_elements(public.patrimonio_estante('{"busca":"zq47"}')->'cartoes') with ordinality t(x, n)), 'resfriador zq47 2/1, banco zq47 1/0, cadeira zq47 1/0, resfriador zq47 1/1', 'junta o mesmo nome e tipo, com foto primeiro e sem os que tiveram baixa');
select is((select concat_ws('/', (x->>'menor')::numeric::int, (x->>'maior')::numeric::int, x->>'foto') from jsonb_array_elements(public.patrimonio_estante('{"busca":"zq47"}')->'cartoes') x where (x->>'n')::int = 2), '1000/3000/https://exemplo.local/a.jpg', 'do menor ao maior valor, com a foto que existir');
select is(public.patrimonio_estante('{"busca":"zq47","tipo":"Móvel"}')->'abas', '{"Móvel": 1, "Outro": 1, "Sem tipo": 1, "Equipamento": 2}'::jsonb, 'as abas não mudam com o tipo escolhido');
select is(public.patrimonio_estante('{"busca":"zq47"}', 1)->>'total', '4', 'em partes, o total continua inteiro');
select is(jsonb_array_length(public.patrimonio_estante('{"busca":"zq47"}', 1)->'cartoes'), 1, 'e vem só a parte pedida');
select is(pg_temp.tela('{"situacao":"baixa"}'), 'Mesa ZQ47 1/0', 'com baixa só quando pedido');
select is(public.patrimonio_estante(jsonb_build_object('busca', 'zq47', 'situacao', s))->>'bens', n, 'filtro ' || s) from (values ('sem_lugar', '2'), ('sem_responsavel', '4'), ('sem_estado', '1'), ('sem_foto', '4'), ('sem_valor', '1'), ('atencao', '2')) v(s, n);
select is(pg_temp.tela('{"tipo":"Sem tipo"}'), 'Banco ZQ47 1/0', 'quem não tem tipo também aparece');
select is(public.patrimonio_estante('{"busca":"zq47","ano":"2020"}')->>'bens', '2', 'filtro do ano da compra');
select is(public.patrimonio_estante('{"busca":"rute teste"}')->>'bens', '1', 'acha pelo responsável');
select is((select string_agg(x->>'num', ' ' order by n) from jsonb_array_elements(public.patrimonio_unidades('{"nome":"resfriador ZQ47","tipo":"Equipamento"}')->'itens') with ordinality t(x, n)), 'ZQ47-2 ZQ47-1', 'por dentro do cartão, sem lugar primeiro');

-- Recusas: nada muda.
select throws_like($$select pg_temp.mudar(1, 1, current_date + 5, 'Sede', null, 'bom')$$, '%ainda não chegou%', 'data no futuro');
select throws_like($$select pg_temp.mudar(1, 1, current_date, ' ', '', '')$$, '%informe o lugar%', 'tudo vazio');
select throws_like($$select pg_temp.mudar(1, 1, current_date, 'Galpão', 'Rute Teste', 'bom')$$, '%nada mudou%', 'igual ao que já estava');
select throws_like($$select pg_temp.mudar(1, 5, current_date, 'Galpão', null, 'bom')$$, '%teve baixa%', 'bem com baixa');
select throws_like($$select pg_temp.mudar(1, 99, current_date, 'Galpão', null, 'bom')$$, '%não existe mais%', 'bem que sumiu');

-- Mudar, repetir e desfazer.
insert into guardado select pg_temp.mudar(1, 1, current_date - 1, ' Cooperativa ', 'Nilo Teste', 'ruim');
select is(pg_temp.bem(1), 'Cooperativa/Nilo Teste/-/ruim', 'o bem muda');
select is((select j->>'lugar' from guardado), 'Galpão', 'e devolve como estava');
select is(pg_temp.mudar(1, 1, current_date - 1, ' Cooperativa ', 'Nilo Teste', 'ruim'), null, 'enviar de novo não repete');
select is((select count(*)::int from public.patrimony_transfers where patrimony_id = pg_temp.u(1, 1)), 1, 'e o histórico tem uma só');
select throws_like($$select pg_temp.mudar(2, 1, current_date - 9, 'Sede', null, 'bom')$$, '%já tem uma mudança em%', 'data anterior à última mudança');
reset role; select pg_temp.sou('pleno'); set local role authenticated;
select is((select public.desfazer_mudanca_do_bem(pg_temp.u(2, 1), j) from guardado), false, 'outra pessoa não desfaz');
reset role; select pg_temp.sou('coord'); set local role authenticated;
select is((select public.desfazer_mudanca_do_bem(pg_temp.u(2, 1), j) from guardado), true, 'quem mudou desfaz');
select is(pg_temp.bem(1) || (select count(*) from public.patrimony_transfers where patrimony_id = pg_temp.u(1, 1)), 'Galpão/Rute Teste/-/bom0', 'e volta como estava, sem deixar histórico');
select is((select public.desfazer_mudanca_do_bem(pg_temp.u(2, 1), j) from guardado), false, 'desfazer duas vezes não faz nada');
select lives_ok($$select pg_temp.mudar(3, 1, current_date, 'Sede', null, 'bom')$$, 'muda outra vez');
reset role; update public.patrimony set location = 'Feira' where id = pg_temp.u(1, 1); select pg_temp.sou('coord'); set local role authenticated;
select is((select public.desfazer_mudanca_do_bem(pg_temp.u(2, 3), j) from guardado), false, 'se o bem mudou depois, não desfaz por cima');
reset role;

select * from finish();
rollback;
