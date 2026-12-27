-- Atendimentos por operador: quem vê, o que entra na fila, passar, recusar e desfazer (tudo fictício).
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);
insert into private.secrets (name, value) values ('cpf_encryption_key', 'chave-de-teste-ci') on conflict (name) do nothing;
create temp table gente (q text primary key, id uuid, papel text, cargo text, ativo boolean);
insert into gente values ('pleno', '46000000-0000-0000-0000-0000000000a1', 'admin', 'Supervisor', true), ('coord', '46000000-0000-0000-0000-0000000000a2', 'admin', 'Coordenador', true),
  ('assist', '46000000-0000-0000-0000-0000000000a3', 'admin', 'Assistente de Campo', true), ('mot', '46000000-0000-0000-0000-0000000000c1', 'motorista', null, true),
  ('ana', '46000000-0000-0000-0000-0000000000b1', 'operator', null, true), ('beto', '46000000-0000-0000-0000-0000000000b2', 'operator', null, false), ('caio', '46000000-0000-0000-0000-0000000000b3', 'operator', null, true);
insert into auth.users (id, instance_id, aud, role, email) select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', q || '46@teste.local' from gente;
insert into public.profiles (id, email, name) select id, q || '46@teste.local', 'Pessoa ' || q from gente on conflict (id) do update set name = excluded.name;
update public.profiles p set job_title = g.cargo from gente g where g.id = p.id;
delete from public.user_roles where user_id in (select id from gente);
insert into public.user_roles (user_id, role, is_active) select id, papel::public.app_role, ativo from gente;
create function pg_temp.sou(_q text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from gente where q = _q), 'role', 'authenticated')::text, true) $$;
create function pg_temp.g(_q text) returns uuid language sql stable as $$ select id from gente where q = _q $$;
create function pg_temp.u(_g int, _n int) returns uuid language sql immutable as $$ select ('46000000-0000-0000-000' || _g || '-' || lpad(_n::text, 12, '0'))::uuid $$;
-- Os atendimentos deste teste que estão na tela, na ordem, com a dona ou o dono da fila.
create function pg_temp.tela() returns text language sql as $$ select string_agg(ltrim(right(x->>'id', 2), '0') || coalesce((select left(q, 1) from gente where id::text = x->>'operador'), '-'), ' ' order by n)
  from jsonb_array_elements(public.fila_dos_operadores()->'itens') with ordinality t(x, n) where x->>'id' like '46000000%' $$;
create function pg_temp.op(_q text, _k text) returns text language sql as $$ select x->>_k from jsonb_array_elements(public.fila_dos_operadores()->'operadores') x where x->>'id' = pg_temp.g(_q)::text $$;
create function pg_temp.dono(_n int) returns text language sql as $$ select coalesce((select q from gente where id = s.operator_id), '-') || '/' || coalesce(right(s.machinery_id::text, 1), '-') || '/' || s.status from public.services s where s.id = pg_temp.u(4, _n) $$;
create temp table guardado (j jsonb);
grant select on gente to authenticated; grant all on guardado to authenticated;

insert into public.settlements (id, name) values (pg_temp.u(1, 1), 'PA 46'), (pg_temp.u(1, 2), 'PA 46 B');
insert into public.demand_types (id, name, category, operation_type) values (pg_temp.u(2, 1), 'PC 46', 'patrulha_mecanizada', 'pc'), (pg_temp.u(2, 2), 'Grade 46', 'patrulha_mecanizada', 'grade'), (pg_temp.u(2, 3), 'Visita 46', 'assistencia_tecnica', null);
insert into public.machinery (id, name, patrimony_number, is_active) values (pg_temp.u(5, 1), 'Maquina 46 A', 'PAT-46-A', true), (pg_temp.u(5, 2), 'Maquina 46 B', 'PAT-46-B', true);
insert into public.operator_demand_types (operator_id, demand_type_id) values (pg_temp.g('ana'), pg_temp.u(2, 1)), (pg_temp.g('caio'), pg_temp.u(2, 2));
insert into public.operator_machinery (operator_id, machinery_id) values (pg_temp.g('ana'), pg_temp.u(5, 1));
insert into public.producers (id, name, cpf, settlement_id) values (pg_temp.u(3, 1), 'CÉLIA SEIS', '52998224725', pg_temp.u(1, 1));
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, machinery_id, dam_paid, dam_paid_at, position) values
  (pg_temp.u(4, 1), pg_temp.u(3, 1), pg_temp.u(2, 1), pg_temp.u(1, 1), '2026-03-01', 'pending', null, pg_temp.u(5, 2), true, '2026-04-02', null),
  (pg_temp.u(4, 2), pg_temp.u(3, 1), pg_temp.u(2, 1), pg_temp.u(1, 2), '2026-03-01', 'pending', pg_temp.g('beto'), pg_temp.u(5, 2), true, '2026-04-01', null),
  (pg_temp.u(4, 3), pg_temp.u(3, 1), pg_temp.u(2, 1), pg_temp.u(1, 1), '2026-03-01', 'proximo', pg_temp.g('beto'), null, false, null, 2),
  (pg_temp.u(4, 4), pg_temp.u(3, 1), pg_temp.u(2, 2), pg_temp.u(1, 1), '2026-03-01', 'proximo', pg_temp.g('caio'), null, false, null, 1),
  (pg_temp.u(4, 5), pg_temp.u(3, 1), pg_temp.u(2, 1), pg_temp.u(1, 1), '2026-03-01', 'pending', null, null, false, null, null),
  (pg_temp.u(4, 6), pg_temp.u(3, 1), pg_temp.u(2, 3), pg_temp.u(1, 1), '2026-03-01', 'proximo', null, null, false, null, null),
  (pg_temp.u(4, 7), pg_temp.u(3, 1), pg_temp.u(2, 1), pg_temp.u(1, 1), '2026-03-01', 'pending', null, null, false, null, null);
-- Pago direto no posto também está pronto; finalizado conta para quem fez.
update public.services set posto_pago_em = '2026-04-03', posto_valor = 100 where id = pg_temp.u(4, 7);
insert into public.services (id, producer_id, demand_type_id, settlement_id, scheduled_date, status, operator_id, completed_at) values (pg_temp.u(4, 8), pg_temp.u(3, 1), pg_temp.u(2, 1), pg_temp.u(1, 1), current_date, 'completed', pg_temp.g('ana'), now());

-- Quem pode.
select ok(not has_function_privilege('anon', 'public.' || f, 'execute'), 'sem login não usa ' || f) from unnest(array['fila_dos_operadores(text)', 'passar_atendimentos(uuid[],uuid)', 'desfazer_passagem(jsonb,uuid)']) f;
select pg_temp.sou('mot'); set local role authenticated;
select is(public.fila_dos_operadores()->'itens', '[]'::jsonb, 'motorista não vê filas');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1)], pg_temp.g('ana'))$$, '%só o escritório%', 'motorista não passa');
reset role; select pg_temp.sou('ana'); set local role authenticated;
select is(public.fila_dos_operadores()->'itens', '[]'::jsonb, 'operador não usa esta tela');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1)], pg_temp.g('ana'))$$, '%só o escritório%', 'operador não passa para si');
select throws_like($$select public.desfazer_passagem('[]', pg_temp.g('ana'))$$, '%só o escritório%', 'nem desfaz');
reset role; select pg_temp.sou('assist'); set local role authenticated;
select is(pg_temp.tela(), '4c 3b 2b 1- 7-', 'Assistente sem restrição vê todas as filas');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1)], pg_temp.g('ana'))$$, '%só o escritório%', 'mas não passa');
select throws_like($$select public.desfazer_passagem('[]', pg_temp.g('ana'))$$, '%só o escritório%', 'nem desfaz');
reset role;
insert into public.operator_settlements (operator_id, settlement_id) values (pg_temp.g('assist'), pg_temp.u(1, 1));
insert into public.operator_demand_types (operator_id, demand_type_id) values (pg_temp.g('assist'), pg_temp.u(2, 1));
select pg_temp.sou('assist'); set local role authenticated;
select is(pg_temp.tela(), '3b 1- 7-', 'com restrição, só o assentamento e o serviço dele');
select is(pg_temp.op('caio', 'nome'), null, 'e não aparece operador sem nada para mostrar');
reset role;
insert into public.operator_machinery (operator_id, machinery_id) values (pg_temp.g('assist'), pg_temp.u(5, 2));
select pg_temp.sou('assist'); set local role authenticated;
select is(pg_temp.tela(), '1-', 'a máquina também restringe');
reset role;

-- O escritório: a fila e os números.
select pg_temp.sou('coord'); set local role authenticated;
select is(pg_temp.tela(), '4c 3b 2b 1- 7-', 'próximos na ordem da fila, depois quem pagou há mais tempo; sem pagar e visita técnica ficam fora');
select is(pg_temp.op('ana', 'feitos') || pg_temp.op('ana', 'ativo') || pg_temp.op('beto', 'ativo'), '1truefalse', 'finalizados do ano e quem está ativo');

-- O que é recusado não muda nada.
select throws_like($$select public.passar_atendimentos('{}', pg_temp.g('ana'))$$, '%marque pelo menos um%', 'lista vazia');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1)], pg_temp.g('beto'))$$, '%não está ativo%', 'para um desativado');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1)], pg_temp.g('pleno'))$$, '%não está ativo%', 'para quem não é operador');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1), pg_temp.u(4, 2)], pg_temp.g('caio'))$$, '%não faz PC 46%', 'para quem não faz o serviço');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1), pg_temp.u(4, 4)], pg_temp.g('ana'))$$, '%já está com um operador ativo%', 'um que já tem quem atenda');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1), pg_temp.u(4, 8)], pg_temp.g('ana'))$$, '%finalizado ou cancelado%', 'um finalizado');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1), pg_temp.u(9, 9)], pg_temp.g('ana'))$$, '%não existe mais%', 'um que sumiu');
select is(pg_temp.dono(1) || ' ' || pg_temp.dono(2), '-/2/pending beto/2/pending', 'e nenhum mudou');

-- Passar e desfazer.
insert into guardado select public.passar_atendimentos(array[pg_temp.u(4, 1), pg_temp.u(4, 2), pg_temp.u(4, 3), pg_temp.u(4, 3)], pg_temp.g('ana'));
select is(pg_temp.dono(1) || ' ' || pg_temp.dono(2) || ' ' || pg_temp.dono(3), 'ana/1/pending ana/1/pending ana/1/proximo', 'passa os três com a máquina dela e sem mudar a situação');
select is((select jsonb_array_length(j) from guardado), 3, 'repetido conta uma vez');
select throws_like($$select public.passar_atendimentos(array[pg_temp.u(4, 1)], pg_temp.g('ana'))$$, '%já está com um operador ativo%', 'enviar de novo não repete');
reset role; select pg_temp.sou('ana'); set local role authenticated;
select lives_ok($$update public.services set status = 'in_progress' where id = pg_temp.u(4, 2)$$, 'a operadora inicia um deles');
reset role; select pg_temp.sou('coord'); set local role authenticated;
select is((select public.desfazer_passagem(j, pg_temp.g('ana')) from guardado), 2, 'desfazer devolve só os que não começaram');
select is(pg_temp.dono(1) || ' ' || pg_temp.dono(2) || ' ' || pg_temp.dono(3), '-/2/pending ana/1/in_progress beto/-/proximo', 'cada um volta para como estava');
select is((select public.desfazer_passagem(j, pg_temp.g('ana')) from guardado), 0, 'desfazer duas vezes não faz nada');
reset role;

-- Com duas máquinas no cadastro, fica a que estava.
insert into public.operator_machinery (operator_id, machinery_id) values (pg_temp.g('ana'), pg_temp.u(5, 2));
select pg_temp.sou('pleno'); set local role authenticated;
select lives_ok($$select public.passar_atendimentos(array[pg_temp.u(4, 1), pg_temp.u(4, 7)], pg_temp.g('ana'))$$, 'passa também com duas máquinas');
select is(pg_temp.dono(1) || ' ' || pg_temp.dono(7), 'ana/2/pending ana/-/pending', 'e a máquina continua a mesma');
select is((select (x->>'pago') || (x->>'pago_em') from jsonb_array_elements(public.fila_dos_operadores()->'itens') x where x->>'id' = pg_temp.u(4, 7)::text), 'posto2026-04-03', 'pago no posto aparece como posto');

-- Já em execução com um desativado: passa e volta em execução.
reset role; update public.services set status = 'in_progress', operator_id = pg_temp.g('beto') where id = pg_temp.u(4, 3); delete from guardado;
select pg_temp.sou('pleno'); set local role authenticated;
insert into guardado select public.passar_atendimentos(array[pg_temp.u(4, 3)], pg_temp.g('ana'));
select is((select public.desfazer_passagem(j, pg_temp.g('ana')) from guardado), 1, 'o que já estava em execução também pode ser desfeito');
select is(pg_temp.dono(3), 'beto/-/in_progress', 'e volta em execução');
reset role;

select * from finish();
rollback;
