-- Importar planilha: quem pode, conferir, gravar tudo ou nada, sem repetir (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text);
insert into gente values ('pleno', '49000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor'), ('coord', '49000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador'),
  ('assist', '49000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo'), ('oper', '49000000-0000-0000-0000-0000000000b1', 'operator', null);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '49@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '49@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, true from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.u(_g int, _n int) returns uuid language sql immutable as $$ select ('49000000-0000-0000-000' || _g || '-' || lpad(_n::text, 12, '0'))::uuid $$;
-- Uma linha da planilha; o que vier em _x troca o padrão.
create function pg_temp.l(_n int, _x jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('n', _n, 'servico', pg_temp.u(2, 1), 'dia', '2019-05-10', 'situacao', 'pending') || _x $$;
create function pg_temp.manda(_e int, variadic _l jsonb[]) returns jsonb language sql as $$ select public.importar_atendimentos(pg_temp.u(9, _e), to_jsonb(_l)) $$;
create function pg_temp.qtd() returns int language sql as $$ select count(*)::int from public.services where demand_type_id = pg_temp.u(2, 1) $$;
grant select on gente to authenticated;

-- CPFs com dígitos impossíveis, de propósito.
insert into public.settlements (id, name) values (pg_temp.u(3, 1), 'Vila Zq49');
insert into public.demand_types (id, name) values (pg_temp.u(2, 1), 'Serviço Zq49');
insert into public.producers (id, name, cpf) values (pg_temp.u(1, 1), 'Zq49 José  da Mata', '00000004901'), (pg_temp.u(1, 2), 'Zq49 Repetida', '00000004902'), (pg_temp.u(1, 3), 'ZQ49 REPETIDA', '00000004903');
insert into public.services (producer_id, demand_type_id, scheduled_date, status) values (pg_temp.u(1, 1), pg_temp.u(2, 1), '2019-05-01', 'pending'), (pg_temp.u(1, 1), pg_temp.u(2, 1), '2019-05-02', 'cancelled');

select ok(not has_function_privilege('anon', 'public.' || f, 'execute'), 'sem login não usa ' || f) from unnest(array['importar_conferir(jsonb)', 'importar_atendimentos(uuid,jsonb)']) f;
select pg_temp.sou('oper'); set local role authenticated;
select throws_like($$select public.importar_conferir('[]')$$, '%só o escritório%', 'operador não confere');
select throws_like($$select pg_temp.manda(1, pg_temp.l(1))$$, '%só o escritório%', 'nem importa');
reset role; select pg_temp.sou('assist'); set local role authenticated;
select throws_like($$select public.importar_conferir('[]')$$, '%só o escritório%', 'Assistente não confere');
select throws_like($$select pg_temp.manda(1, pg_temp.l(1))$$, '%só o escritório%', 'nem importa');
reset role; select pg_temp.sou('coord'); set local role authenticated;

create temp table c as select x->>'por' as por, x->>'id' as id, (x->>'ja')::int as ja, (x->>'n')::int as n, x from jsonb_array_elements(public.importar_conferir(jsonb_build_array(
  pg_temp.l(3, '{"cpf": "000.000.049-01", "nome": "Outro Nome", "dia": "2019-05-01"}'), pg_temp.l(4, '{"nome": "zq49 jose da mata", "dia": "2019-05-02"}'),
  pg_temp.l(5, '{"nome": "Zq49 repetida"}'), pg_temp.l(6, '{"nome": "Zq49 Ninguém", "cpf": "00000004999"}'), pg_temp.l(7, '{"nome": "Zq49 Jose da Mata", "servico": null, "dia": null}')))) x;
select is((select (por, id, ja)::text from c where n = 3), '(cpf,' || pg_temp.u(1, 1) || ',1)', 'acha pelo CPF e diz que já existe');
select is((select (por, id, ja)::text from c where n = 4), '(nome,' || pg_temp.u(1, 1) || ',0)', 'acha pelo nome sem acento; cancelado não conta');
select is((select (por, id)::text from c where n = 5), '(varios,)', 'dois com o mesmo nome: não escolhe sozinho');
select is((select (por, id, ja)::text from c where n = 6), '(,,0)', 'quem não existe vem vazio');
select is((select (por, ja)::text from c where n = 7), '(nome,0)', 'linha ainda sem serviço ou data não quebra');
select ok((select bool_and((select array_agg(k order by k) from jsonb_object_keys(x) k) = array['id', 'ja', 'n', 'nome', 'por']) from c), 'a resposta não traz CPF');

-- Tudo ou nada.
select throws_like($$select pg_temp.manda(2, pg_temp.l(1, '{"nome": "Zq49 Nova", "cpf": "00000004910"}'), pg_temp.l(2, '{"nome": "Zq49 Sem CPF"}'))$$, '%CPF do produtor da linha 2%', 'sem CPF não cria');
select is((select count(*)::int from public.producers where name = 'Zq49 Nova'), 0, 'e a outra linha também não ficou');
select throws_like($$select pg_temp.manda(2, pg_temp.l(1, '{"nome": "Zq49 Nova", "cpf": "00000004910", "servico": "49000000-0000-0000-0002-000000000099"}'))$$, '%foreign key%', 'serviço que não existe derruba tudo');
select is((select count(*)::int from public.producers where name = 'Zq49 Nova'), 0, 'inclusive o produtor criado antes');
select throws_like($$select pg_temp.manda(2, pg_temp.l(8, '{"produtor": "49000000-0000-0000-0001-000000000001", "dia": "0026-05-01"}'))$$, '%datas da linha 8%', 'ano impossível não entra');
select is(pg_temp.manda(2, pg_temp.l(1, '{"produtor": "49000000-0000-0000-0001-000000000001", "dia": "2019-05-01"}'), pg_temp.l(2, '{"nome": "Zq49 Nova", "cpf": "00000004910"}'))->'repetidas', '[1]'::jsonb, 'se uma já existe, diz qual');
select is(pg_temp.manda(2, pg_temp.l(1, '{"produtor": "49000000-0000-0000-0001-000000000001"}'), pg_temp.l(2, '{"nome": "Outro jeito", "cpf": "000.000.049-01"}'))->'repetidas', '[2]'::jsonb, 'e percebe a repetida dentro da planilha');
select is(pg_temp.qtd(), 2, 'e nada foi gravado');

select is(pg_temp.manda(3, pg_temp.l(1, '{"nome": "Zq49 Nova", "cpf": "00000004910", "telefone": "(66) 99999-9999", "assentamento": "49000000-0000-0000-0003-000000000001", "localidade": "Beira Zq49", "situacao": "completed", "finalizado": "2019-05-31", "cadastro": "2019-05-01", "area": 2.5}'),
  pg_temp.l(2, '{"nome": "Zq49 Nova", "cpf": "000.000.049-10", "dia": "2019-05-11", "assentamento": "49000000-0000-0000-0003-000000000001", "localidade": "beira zq49", "dam_paga": true}'),
  pg_temp.l(3, '{"produtor": "49000000-0000-0000-0001-000000000001", "dia": "2019-05-01", "mesmo_assim": true}')), '{"total": 3, "novos": 1, "repetidas": [], "ja_enviado": false}'::jsonb, 'grava as três e cria uma pessoa só');
select is((select count(*)::int from public.locations where settlement_id = pg_temp.u(3, 1)), 1, 'e uma localidade só');
select is((select (s.worked_area, s.priority, s.appointment_date, (s.completed_at at time zone 'America/Cuiaba')::date, (s.completed_at at time zone 'UTC')::date, (s.created_at at time zone 'America/Cuiaba')::date, l.name)::text from public.services s join public.locations l on l.id = s.location_id where s.id = md5(pg_temp.u(9, 3) || ':1')::uuid), '(2.5,medium,2019-05-31,2019-05-31,2019-05-31,2019-05-01,"Beira Zq49")', 'com os dados e o dia certo em qualquer fuso');
select ok((select not dam_paid and dam_revisao_em is not null from public.services where id = md5(pg_temp.u(9, 3) || ':2')::uuid), 'pagamento informado pelo Coordenador fica em revisão');
select is((select created_by from public.services where id = md5(pg_temp.u(9, 3) || ':2')::uuid), '49000000-0000-0000-0000-0000000000a2'::uuid, 'guarda quem importou');
select is(pg_temp.manda(3, pg_temp.l(1, '{"nome": "Zq49 Nova", "cpf": "00000004910"}'), pg_temp.l(2, '{"nome": "Zq49 Nova", "cpf": "00000004910", "dia": "2019-05-11"}'), pg_temp.l(3, '{"produtor": "49000000-0000-0000-0001-000000000001"}')), '{"total": 3, "novos": 0, "repetidas": [], "ja_enviado": true}'::jsonb, 'mandar de novo não repete');
select is(pg_temp.qtd(), 5, 'continuam as mesmas');

-- Mil linhas dentro do tempo do banco; mais que isso, recusa.
set local statement_timeout = '8s';
select is(public.importar_atendimentos(pg_temp.u(9, 5), (select jsonb_agg(pg_temp.l(i, jsonb_build_object('nome', 'Zq49 Pessoa ' || i, 'cpf', lpad((490000 + i)::text, 11, '0'))) order by i) from generate_series(1, 1000) i))->>'total', '1000', 'mil linhas com mil pessoas novas');
select is(jsonb_array_length(public.importar_conferir((select jsonb_agg(pg_temp.l(i, jsonb_build_object('nome', 'Zq49 Pessoa ' || i))) from generate_series(1, 1000) i))), 1000, 'e confere mil');
select throws_like($$select public.importar_conferir((select jsonb_agg(pg_temp.l(i)) from generate_series(1, 1001) i))$$, '%1.000 linhas%', 'mil e uma não');
select is((select count(*)::int from public.producers where name like 'Zq49 Pessoa %'), 1000, 'todas no cadastro');
select * from finish();
rollback;
