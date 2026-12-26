-- O cargo de quem está logado é perguntado uma vez por consulta, nunca uma vez por linha.
-- Regra nova que esquecer o "(select ...)" deixa a lista lenta com anos de dados: este teste avisa.
begin;
select plan(3);

select is_empty(
  $$ select tablename || '.' || policyname from pg_policies
      where schemaname = 'public'
        and qual ~ '(?<!SELECT )(has_role\(auth\.uid\(\), ''\w+''::app_role\)|(pode_gerir_associacoes|pode_gerir_oficios|is_coordenador)\(auth\.uid\(\)\))' $$,
  'nenhuma regra pergunta o cargo linha por linha');

select is(
  (select qual from pg_policies where schemaname = 'public' and tablename = 'services' and policyname = 'Admins and operators can view services'),
  '(( SELECT has_role(auth.uid(), ''admin''::app_role) AS has_role) OR ( SELECT has_role(auth.uid(), ''operator''::app_role) AS has_role))',
  'a regra de quem vê os atendimentos continua a mesma: escritório ou operador');

select isnt_empty(
  $$ select 1 from pg_policies where schemaname = 'public' and tablename = 'services'
       and policyname = 'Operators can update services' and with_check like '%operator_id = auth.uid()%' $$,
  'o que o operador pode gravar não foi tocado');

select * from finish();
rollback;
