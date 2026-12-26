-- Auditoria: o diário das mudanças e a história de um registro.
-- Só leitura. O histórico gravado não muda, e continua sem ninguém poder alterar pelo site.

-- O Assistente de Campo não tem esta tela; agora o banco também recusa.
alter policy "Admins can view audit log" on public.audit_log using ((select public.eh_escritorio()));
-- Quem grava é o próprio banco; ninguém escreve no histórico, nem com uma regra criada por engano.
revoke insert, update, delete, truncate, references, trigger on public.audit_log from anon, authenticated;
revoke select on public.audit_log from anon;
create index if not exists idx_audit_log_registro on public.audit_log (record_id);

-- Para comparar nomes sem ligar para acento nem maiúscula.
create or replace function public.auditoria_texto(text) returns text
language sql immutable parallel safe set search_path to 'public' as $$
select translate(lower($1), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

-- De que assunto é a mudança: valores, exclusoes e acessos. Uma mudança pode ter mais de um, ou nenhum.
create or replace function public.auditoria_assuntos(text, text, text[]) returns text[]
language sql immutable parallel safe set search_path to 'public' as $$
select array_remove(array[
  case when $1 = 'sefaz_comprovantes' or exists (select 1 from unnest($3) c where c ~ '^(dam|posto|restituicao)_' or c in ('limestone_paid', 'value', 'current_value', 'valor', 'preco')) then 'valores' end,
  case when $2 = 'DELETE' then 'exclusoes' end,
  case when $1 in ('auth.users', 'profiles', 'user_roles') then 'acessos' end], null)
$$;

-- O CPF e o caminho dos arquivos não saem daqui: só se havia algo ou não.
create or replace function public.auditoria_limpa(jsonb) returns jsonb
language sql immutable parallel safe set search_path to 'public' as $$
select jsonb_object_agg(k, case when v <> 'null'::jsonb and (k in ('cpf', 'cpf_encrypted', 'cnh_numero', 'conteudo_html', 'posto_comprovante') or k ~ '_(url|url_2|url_3|path)$') then '"•"'::jsonb else v end) from jsonb_each($1) e(k, v)
$$;

-- O nome de cada código. O que já foi excluído ainda tem nome no próprio histórico.
create or replace function public.auditoria_nomes(uuid[]) returns jsonb
language sql stable security invoker set search_path to 'public' as $$
select coalesce(jsonb_object_agg(id, nome), '{}'::jsonb) from (
  select distinct on (id) id, nome from (
    select 1 as vez, id, name as nome from public.profiles where id = any($1)
    union all select 1, id, name from public.producers where id = any($1)
    union all select 1, id, name from public.settlements where id = any($1)
    union all select 1, id, name from public.glebas where id = any($1)
    union all select 1, id, name from public.locations where id = any($1)
    union all select 1, id, name from public.machinery where id = any($1)
    union all select 1, id, name from public.demand_types where id = any($1)
    union all select 1, id, name from public.responsible_technicians where id = any($1)
    union all select 1, id, name from public.producer_properties where id = any($1)
    union all select 1, id, name from public.condutores where id = any($1)
    union all select 1, id, nome from public.indicadores where id = any($1)
    union all select 1, id, nome from public.associacoes where id = any($1)
    union all select 1, id, nome from public.vitrine_fornecedores where id = any($1)
    union all select 1, id, nome from public.vitrine_produtos where id = any($1)
    union all select 1, id, 'nº ' || numero || '/' || ano from public.oficios where id = any($1)
    union all select 1, s.id, p.name from public.services s join public.producers p on p.id = s.producer_id where s.id = any($1)
    union all select 1, e.id, p.name from public.deliveries e join public.producers p on p.id = e.producer_id where e.id = any($1)
    union all select 2, record_id, coalesce(old_data->>'name', old_data->>'nome') from public.audit_log where record_id = any($1) and action = 'DELETE'
  ) t where nome is not null order by id, vez
) u
$$;

-- O diário: sete colunas (dias, semanas ou meses), os totais por assunto e as mudanças, da mais nova para a mais antiga.
-- Com busca, olha o histórico inteiro: o que a pessoa fez e o que mudou no registro com aquele nome.
create or replace function public.auditoria_diario(_ate date default null, _passo text default 'dia', _coluna date default null, _assunto text default null, _tabela text default null,
  _acao text default null, _busca text default null, _limite integer default 30, _antes timestamptz default null, _antes_id uuid default null, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with u as (
  select case _passo when 'semana' then 'week' when 'mes' then 'month' else 'day' end as nome, case _passo when 'semana' then interval '1 week' when 'mes' then interval '1 month' else interval '1 day' end as passo,
         nullif(public.auditoria_texto(btrim(_busca)), '') as busca
),
j as (
  select busca, passo, c - 6 * passo as ini, c + passo as fim, (c - 6 * passo) at time zone _fuso as de, (c + passo) at time zone _fuso as ate
    from u, lateral (select date_trunc(u.nome, coalesce(_ate, (now() at time zone _fuso)::date)::timestamp) as c) x
),
-- Quem casa com a busca, contando o que foi excluído ou trocou de nome.
saiu as materialized (
  select table_name as t, record_id as id, action, public.auditoria_texto(coalesce(old_data->>'name', old_data->>'nome')) as nome, old_data->>'producer_id' as produtor, old_data->>'user_id' as pessoa
    from public.audit_log where (select busca from j) is not null and (action = 'DELETE' or changed_fields && array['name', 'nome'])
),
gente as materialized (
  select id from public.profiles, j where strpos(public.auditoria_texto(name), j.busca) > 0 union select id from saiu, j where t = 'profiles' and strpos(nome, j.busca) > 0
),
produtor as materialized (
  select id from public.producers, j where strpos(public.auditoria_texto(name), j.busca) > 0 union select id from saiu, j where t = 'producers' and strpos(nome, j.busca) > 0
),
achado as materialized (
  select id from gente union select id from produtor
  union select r.id from public.user_roles r join gente g on g.id = r.user_id
  union select s.id from public.services s join produtor p on p.id = s.producer_id
  union select f.id from public.service_photos f join public.services s on s.id = f.service_id join produtor p on p.id = s.producer_id
  union select e.id from public.deliveries e join produtor p on p.id = e.producer_id
  union select x.id from public.producer_properties x join produtor p on p.id = x.producer_id
  union select id from public.patrimony, j where strpos(public.auditoria_texto(name), j.busca) > 0
  union select id from public.machinery, j where strpos(public.auditoria_texto(name), j.busca) > 0
  union select id from public.condutores, j where strpos(public.auditoria_texto(name), j.busca) > 0
  union select id from public.indicadores, j where strpos(public.auditoria_texto(nome), j.busca) > 0
  union select id from public.associacoes, j where strpos(public.auditoria_texto(nome), j.busca) > 0
  union select id from public.vitrine_fornecedores, j where strpos(public.auditoria_texto(nome), j.busca) > 0
  union select id from saiu, j where strpos(nome, j.busca) > 0 or produtor in (select id::text from produtor) or pessoa in (select id::text from gente)
),
base as materialized (
  select id, changed_at, public.auditoria_assuntos(table_name, action, changed_fields) as assuntos from public.audit_log
   where (select busca from j) is null and changed_at >= (select de from j) and changed_at < (select ate from j) and (_tabela is null or table_name = _tabela) and (_acao is null or action = _acao)
  union all
  select id, changed_at, public.auditoria_assuntos(table_name, action, changed_fields) from public.audit_log
   where (select busca from j) is not null and (actor_id in (select id from gente) or record_id in (select id from achado)) and (_tabela is null or table_name = _tabela) and (_acao is null or action = _acao)
),
certo as materialized (select id, changed_at from base where _assunto is null or _assunto = any(assuntos)),
visto as materialized (
  select c.id, c.changed_at from certo c, j where _coluna is null or j.busca is not null
      or (c.changed_at >= _coluna::timestamp at time zone _fuso and c.changed_at < (_coluna::timestamp + j.passo) at time zone _fuso)
),
pagina as materialized (
  select a.id, a.changed_at, a.table_name, a.action, a.actor_id, a.record_id, a.changed_fields, coalesce(a.new_data, a.old_data) as d,
         (select jsonb_object_agg(k, a.old_data->k) from unnest(a.changed_fields) k) as antes, (select jsonb_object_agg(k, a.new_data->k) from unnest(a.changed_fields) k) as depois
    from public.audit_log a where a.id in (
      select id from visto where _antes is null or (changed_at, id) < (_antes, coalesce(_antes_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)) order by changed_at desc, id desc limit least(greatest(coalesce(_limite, 30), 1), 200))
),
linha as materialized (
  select p.*, case when table_name in ('auth.users', 'profiles') then record_id::text else coalesce(d->>'producer_id', d->>'user_id', d->>'service_id', d->>'delivery_id', d->>'machinery_id', d->>'associacao_id', d->>'fornecedor_id', d->>'oficio_id') end as ref from pagina p
),
codigo as (
  select actor_id::text as v from linha union select ref from linha union select d->>'demand_type_id' from linha
  union select x.v from linha, lateral (select value from jsonb_each_text(antes) union all select value from jsonb_each_text(depois)) x(v)
)
select jsonb_build_object(
  'total', (select count(*) from visto),
  'quadros', (select jsonb_build_object('tudo', count(*), 'valores', count(*) filter (where 'valores' = any(assuntos)), 'exclusoes', count(*) filter (where 'exclusoes' = any(assuntos)), 'acessos', count(*) filter (where 'acessos' = any(assuntos))) from base),
  'colunas', (select coalesce(jsonb_agg(jsonb_build_object('ini', g::date, 'n', (select count(*) from certo c where c.changed_at >= g at time zone _fuso and c.changed_at < (g + j.passo) at time zone _fuso)) order by g), '[]'::jsonb)
                from j, lateral generate_series(j.ini, j.fim - j.passo, j.passo) g where j.busca is null),
  -- Período vazio: em que dia foi a mudança anterior, para a tela oferecer o caminho.
  'anterior', case when (select busca from j) is null and not exists (select 1 from certo) then
      (select (a.changed_at at time zone _fuso)::date from public.audit_log a where a.changed_at < (select de from j) and (_tabela is null or a.table_name = _tabela) and (_acao is null or a.action = _acao)
          and (_assunto is null or _assunto = any(public.auditoria_assuntos(a.table_name, a.action, a.changed_fields))) order by a.changed_at desc limit 1) end,
  'nomes', public.auditoria_nomes(array(select case when v ~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then v::uuid end from codigo)),
  'linhas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'em', changed_at, 'quem', actor_id, 'tabela', table_name, 'acao', action, 'registro', record_id, 'ref', ref,
      'nome', case when table_name = 'oficios' then 'nº ' || (d->>'numero') || '/' || (d->>'ano') else coalesce(d->>'name', d->>'nome') end, 'servico', d->>'demand_type_id',
      'campos', coalesce(to_jsonb(changed_fields), '[]'::jsonb), 'antes', coalesce(public.auditoria_limpa(antes), '{}'::jsonb), 'depois', coalesce(public.auditoria_limpa(depois), '{}'::jsonb)) order by changed_at desc, id desc), '[]'::jsonb) from linha))
$$;

-- A história de um registro, do primeiro passo ao último. A de uma pessoa junta o cadastro, o acesso e a senha.
create or replace function public.auditoria_registro(_tabela text, _registro uuid)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with todos as materialized (
  select a.* from public.audit_log a where _tabela not in ('auth.users', 'profiles', 'user_roles') and a.table_name = _tabela and a.record_id = _registro
  union all select a.* from public.audit_log a where _tabela in ('auth.users', 'profiles', 'user_roles') and a.table_name in ('auth.users', 'profiles') and a.record_id = _registro
  union all select a.* from public.audit_log a where _tabela in ('auth.users', 'profiles', 'user_roles') and a.table_name = 'user_roles' and coalesce(a.new_data, a.old_data)->>'user_id' = _registro::text
),
passo as materialized (select t.*, row_number() over (partition by table_name order by changed_at, id) as vez from (select * from todos order by changed_at desc, id desc limit 200) t),
codigo as (
  select actor_id::text as v from passo
  union select x.v from passo, lateral (select value from jsonb_each_text(old_data) union all select value from jsonb_each_text(new_data)) x(v)
)
select jsonb_build_object('total', (select count(*) from todos),
  'nomes', public.auditoria_nomes(array(select case when v ~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then v::uuid end from codigo)),
  -- O estado de antes vai inteiro só no primeiro passo e na exclusão; nos outros, só o que mudou.
  'passos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'em', changed_at, 'quem', actor_id, 'tabela', table_name, 'acao', action, 'registro', record_id, 'campos', coalesce(to_jsonb(changed_fields), '[]'::jsonb),
      'antes', coalesce(public.auditoria_limpa(case when vez = 1 or action = 'DELETE' then old_data else (select jsonb_object_agg(k, old_data->k) from unnest(changed_fields) k) end), '{}'::jsonb),
      'depois', coalesce(public.auditoria_limpa(new_data), '{}'::jsonb)) order by changed_at, id), '[]'::jsonb) from passo))
$$;

revoke all on function public.auditoria_texto(text), public.auditoria_assuntos(text, text, text[]), public.auditoria_limpa(jsonb), public.auditoria_nomes(uuid[]),
  public.auditoria_diario(date, text, date, text, text, text, text, integer, timestamptz, uuid, text), public.auditoria_registro(text, uuid) from public, anon;
grant execute on function public.auditoria_texto(text), public.auditoria_assuntos(text, text, text[]), public.auditoria_limpa(jsonb), public.auditoria_nomes(uuid[]),
  public.auditoria_diario(date, text, date, text, text, text, text, integer, timestamptz, uuid, text), public.auditoria_registro(text, uuid) to authenticated, service_role;
