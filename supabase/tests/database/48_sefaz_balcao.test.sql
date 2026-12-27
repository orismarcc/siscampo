-- SEFAZ no balcão: quem vê, achar, registrar sem repetir, somas e a trava de excluir (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text);
insert into gente values ('pleno', '48000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor'), ('coord', '48000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador'),
  ('assist', '48000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo'), ('oper', '48000000-0000-0000-0000-0000000000b1', 'operator', null);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '48@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '48@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, true from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.u(_g int, _n int) returns uuid language sql immutable as $$ select ('48000000-0000-0000-000' || _g || '-' || lpad(_n::text, 12, '0'))::uuid $$;
create function pg_temp.acha(_b text) returns text language sql as $$ select string_agg(x->>'nome', ', ' order by n) from jsonb_array_elements(public.sefaz_achar(_b, '2019-03-12')->'pessoas') with ordinality t(x, n) $$;
create function pg_temp.reg(_r int, _p int, _dia date, _q int default 1, _assim boolean default false) returns jsonb language sql as $$ select public.sefaz_registrar(pg_temp.u(2, _r), pg_temp.u(1, _p), _dia, 'Nota Fiscal', _q, ' ', _assim) $$;
create function pg_temp.tem(_p int, _dia date) returns int language sql as $$ select count(*)::int from public.sefaz_services where sefaz_producer_id = pg_temp.u(1, _p) and service_date = _dia $$;
grant select on gente to authenticated;

-- Documentos com dígitos impossíveis, de propósito.
insert into public.settlements (id, name) values (pg_temp.u(3, 1), 'Vila Zq48');
insert into public.sefaz_producers (id, name, cpf, phone, settlement_id, location) values
  (pg_temp.u(1, 1), 'ZQ48 MARTA SILVA NUNES', '000.000.048-00', '(66) 90000-4801', pg_temp.u(3, 1), null),
  (pg_temp.u(1, 2), 'ZQ48 JOSÉ', null, null, null, 'Beira Zq48'), (pg_temp.u(1, 3), 'ANA ZQ48 JOSÉ', null, null, null, null), (pg_temp.u(1, 4), 'ZQ48 SEM NADA', '48', null, null, null);
insert into public.producers (id, name, cpf) values (pg_temp.u(4, 1), 'Marta Zq48', '00000004800');
insert into public.sefaz_services (sefaz_producer_id, service_type, service_date, notes) values
  (pg_temp.u(1, 1), 'Nota Fiscal', '2019-03-11', null), (pg_temp.u(1, 1), 'Boleto GTA', '2019-03-12', 'dois lotes'), (pg_temp.u(1, 3), 'Nota Fiscal', '2019-03-12', null),
  (pg_temp.u(1, 3), 'Nota Fiscal', '2019-04-30', null), (pg_temp.u(1, 1), 'Outros', '2018-03-31', null);
insert into public.sefaz_comprovantes (mes, file_path, file_name, mime_type) values ('2019-03-01', '2019-03/zq48.pdf', 'folha.pdf', 'application/pdf');

-- Quem pode.
select ok(not has_function_privilege('anon', 'public.' || f, 'execute'), 'sem login não usa ' || f) from unnest(array['sefaz_combina(text,text,text,text)', 'sefaz_achar(text,date,integer)', 'sefaz_lista(date,date,text,integer)', 'sefaz_semana(date)', 'sefaz_ano(integer)', 'sefaz_pessoa(uuid,integer)', 'sefaz_registrar(uuid,uuid,date,text,integer,text,boolean)']) f;
select pg_temp.sou(q) from gente where q = 'oper'; set local role authenticated;
select is(public.sefaz_achar('zq48', '2019-03-12'), '{"total": 0, "pessoas": []}'::jsonb, 'operador não acha ninguém');
select is(public.sefaz_lista('2019-03-01', '2019-03-31')->>'total', '0', 'nem vê a lista');
select is(public.sefaz_pessoa(pg_temp.u(1, 1)), null, 'nem a ficha');
select throws_like($$select pg_temp.reg(1, 1, '2019-03-13')$$, '%só o escritório%', 'nem registra');
reset role; select pg_temp.sou('assist'); set local role authenticated;
select is(public.sefaz_ano(2019)->>'total', '0', 'Assistente não vê os números');
select throws_like($$select pg_temp.reg(1, 1, '2019-03-13')$$, '%só o escritório%', 'nem registra');
reset role; select pg_temp.sou('coord'); set local role authenticated;

-- Achar.
select is(pg_temp.acha('zq48 jose'), 'ZQ48 JOSÉ, ANA ZQ48 JOSÉ', 'sem acento, e quem começa pelo que foi digitado vem antes');
select is(pg_temp.acha('nunes marta'), 'ZQ48 MARTA SILVA NUNES', 'palavras em qualquer ordem');
select is(pg_temp.acha('vila zq48'), 'ZQ48 MARTA SILVA NUNES', 'pelo assentamento');
select is(pg_temp.acha('000.000.048'), 'ZQ48 MARTA SILVA NUNES', 'pelo documento');
select is(pg_temp.acha('900004801'), 'ZQ48 MARTA SILVA NUNES', 'pelo telefone');
select is(public.sefaz_achar('zq48', '2019-03-12', 1)->>'total', '4', 'em partes, o total continua inteiro');
select is((select x->'no_dia' from jsonb_array_elements(public.sefaz_achar('marta', '2019-03-12')->'pessoas') x where x->>'id' = pg_temp.u(1, 1)::text), '["Boleto GTA"]'::jsonb, 'traz o que já fez no dia');

-- Somas.
select is(public.sefaz_lista('2019-03-01', '2019-03-31') - 'itens', '{"total": 3, "pessoas": 2, "achados": 3, "tipos": {"Nota Fiscal": 2, "Boleto GTA": 1}}'::jsonb, 'o mês soma certo');
select is(public.sefaz_lista('2019-03-01', '2019-03-31', 'ana') - 'itens', '{"total": 3, "pessoas": 2, "achados": 1, "tipos": {"Nota Fiscal": 2, "Boleto GTA": 1}}'::jsonb, 'a busca só muda a lista');
select is((select string_agg(x->>'dia', ' ' order by n) from jsonb_array_elements(public.sefaz_lista('2019-03-01', '2019-03-31', '', 2)->'itens') with ordinality t(x, n)), '2019-03-12 2019-03-12', 'os mais novos primeiro, só a parte pedida');
select is(public.sefaz_semana('2019-03-12')->'dias'->1, '{"n": 2, "dia": "2019-03-12"}'::jsonb, 'a semana começa na segunda');
select is(public.sefaz_semana('2019-03-12')->>'anterior', '2019-03-11', 'e diz o último dia com atendimento');
select is(public.sefaz_ano(2019)->'meses'->2, '{"n": 3, "mes": 3, "antes": 1, "folhas": 1}'::jsonb, 'o mês com o do ano anterior e a folha');
select is(public.sefaz_ano(2019)->>'total', '4', 'o ano não mistura com o anterior');
select is(public.sefaz_pessoa(pg_temp.u(1, 1), 1) - array['id', 'itens'], jsonb_build_object('nome', 'ZQ48 MARTA SILVA NUNES', 'telefone', '(66) 90000-4801', 'assentamento', 'Vila Zq48', 'localidade', null, 'documento', '{"tipo": "CPF", "final": "00"}'::jsonb, 'produtor', pg_temp.u(4, 1), 'total', 3, 'tipos', '{"Outros": 1, "Boleto GTA": 1, "Nota Fiscal": 1}'::jsonb), 'a ficha soma tudo, acha o cadastro em Produtores e esconde o documento');
select is(public.sefaz_pessoa(pg_temp.u(1, 4))->>'produtor', null, 'documento incompleto não liga a ninguém');

-- Registrar.
select is(jsonb_array_length(pg_temp.reg(1, 2, '2019-03-13', 2)->'ids'), 2, 'registra duas de uma vez');
select lives_ok($$select pg_temp.reg(1, 2, '2019-03-13', 2)$$, 'o mesmo envio de novo');
select is(pg_temp.tem(2, '2019-03-13'), 2, 'não repete');
select is(pg_temp.reg(2, 2, '2019-03-13'), '{"ja": 2, "ids": []}'::jsonb, 'outro envio igual no mesmo dia avisa');
select is(pg_temp.tem(2, '2019-03-13'), 2, 'e não grava');
select is(jsonb_array_length(pg_temp.reg(2, 2, '2019-03-13', 1, true)->'ids'), 1, 'confirmado, grava');
select ok((select bool_and(signed_list and notes is null) from public.sefaz_services where sefaz_producer_id = pg_temp.u(1, 2)), 'nasce como assinado e sem observação vazia');
select throws_like($$select pg_temp.reg(3, 2, current_date + 5)$$, '%ainda não chegou%', 'dia no futuro');
select throws_like($$select pg_temp.reg(3, 2, '2019-03-13', 21)$$, '%de 1 a 20%', 'quantidade demais');
select throws_like($$select pg_temp.reg(3, 99, '2019-03-13')$$, '%não existe mais%', 'pessoa que sumiu');

-- Excluir.
select throws_ok($$delete from public.sefaz_producers where id = pg_temp.u(1, 1)$$, '23503', null, 'quem tem atendimento não pode ser excluído');
select lives_ok($$delete from public.sefaz_producers where id = pg_temp.u(1, 4)$$, 'quem não tem, pode');
reset role;

select * from finish();
rollback;
