-- Consultas rápidas com anos de dados.
-- Quem vê o quê NÃO muda. Muda só quantas vezes o banco pergunta o cargo da pessoa: antes, uma vez
-- por linha da tabela; agora, uma vez por consulta. A resposta é a mesma para todas as linhas,
-- porque depende só de quem está logado.
do $$
declare
  p record;
  regra text;
begin
  for p in
    select tablename, policyname, qual from pg_policies
     where schemaname = 'public' and qual is not null
  loop
    regra := regexp_replace(
      p.qual,
      '(?<!SELECT )(has_role\(auth\.uid\(\), ''\w+''::app_role\)|(?:pode_gerir_associacoes|pode_gerir_oficios|is_coordenador)\(auth\.uid\(\)\))',
      '(select \1)', 'g');
    if regra <> p.qual then
      execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, regra);
    end if;
  end loop;
end
$$;
