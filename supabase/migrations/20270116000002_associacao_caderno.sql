-- ============================================================================
-- CADERNO DA ASSOCIAÇÃO
--
-- Regra do dono: a Secretaria vê o que a associação cadastra; a associação NÃO
-- vê nada da Secretaria (nem de outra associação).
--
--  * associacao_usuarios   — quem entra por qual associação (só o servidor grava).
--  * associacao_produtores — cadastro PRÓPRIO da associação (CPF e localização).
--  * associacao_atendimentos ganha associado_id e situacao. A associação só
--    enxerga o que ela lançou (associado_id preenchido), nunca o que a equipe lançou.
--  * BLOQUEIO POR PADRÃO: regra restritiva em TODAS as outras tabelas e nos
--    arquivos. Para todo o resto do sistema a regra é verdadeira: nada muda.
--  * opcoes_do_caderno() — a única janela: nomes dos serviços e das máquinas
--    cedidas à própria associação.
-- ============================================================================

-- ── Quem é ───────────────────────────────────────────────────────────────────
create table public.associacao_usuarios (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null unique references auth.users(id) on delete cascade,
  associacao_id  uuid not null references public.associacoes(id) on delete cascade,
  funcao         text not null check (funcao in ('presidente', 'colaborador')),
  created_at     timestamptz not null default now(),
  secretaria_id  uuid not null default public.minha_secretaria() references public.secretarias(id) on delete restrict
);

-- Vale mesmo para acesso desativado: desativado continua barrado.
create or replace function public.eh_associacao() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'associacao')
$$;

-- A associação de quem está logado; nulo para quem não é, ou está desativado.
create or replace function public.minha_associacao() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select au.associacao_id from public.associacao_usuarios au
  join public.user_roles r on r.user_id = au.user_id and r.role = 'associacao' and r.is_active
  where au.user_id = auth.uid()
$$;

-- ── Produtores da associação ─────────────────────────────────────────────────
create table public.associacao_produtores (
  id             uuid primary key default gen_random_uuid(),
  associacao_id  uuid not null default public.minha_associacao() references public.associacoes(id) on delete cascade,
  nome           text not null check (length(trim(nome)) between 3 and 120),
  cpf            text not null check (cpf ~ '^\d{11}$'),
  telefone       text check (telefone is null or length(telefone) <= 20),
  comunidade     text not null check (length(trim(comunidade)) between 2 and 120),
  latitude       numeric(9,6),
  longitude      numeric(9,6),
  referencia     text check (referencia is null or length(referencia) <= 300),
  associado      boolean not null,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  secretaria_id  uuid not null default public.minha_secretaria() references public.secretarias(id) on delete restrict,
  constraint associacao_produtores_cpf_unico unique (associacao_id, cpf),
  constraint associacao_produtores_ponto check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180))
);

-- ── Atendimentos ─────────────────────────────────────────────────────────────
alter table public.associacao_atendimentos
  add column associado_id uuid references public.associacao_produtores(id), -- sem cascata: não se apaga produtor com atendimento
  add column situacao text not null default 'feito' check (situacao in ('fila', 'exec', 'feito'));
create index idx_associacao_atendimentos_associado on public.associacao_atendimentos (associado_id);

-- O que a associação lançou só ela altera, e nunca carrega cadastro da Secretaria.
create or replace function public.fn_atendimento_do_caderno() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare nome_dele text;
begin
  if tg_op = 'DELETE' then
    -- A equipe não apaga o que a associação lançou. Excluir a associação inteira continua apagando tudo.
    if old.associado_id is not null and auth.uid() is not null and not public.eh_associacao()
       and exists (select 1 from public.associacoes a where a.id = old.associacao_id) then
      raise exception 'Atendimento: este foi lançado pela associação e só ela pode apagar.' using errcode = 'insufficient_privilege';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.associado_id is not null and auth.uid() is not null and not public.eh_associacao() then
    -- Apagar uma máquina solta o vínculo sozinho; isso continua valendo.
    if (to_jsonb(new) - 'machinery_id' - 'updated_at') is distinct from (to_jsonb(old) - 'machinery_id' - 'updated_at')
       or (new.machinery_id is not null and new.machinery_id is distinct from old.machinery_id) then
      raise exception 'Atendimento: este foi lançado pela associação e só ela pode alterar.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  if new.associado_id is null then
    return new;
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null and not public.eh_associacao() then
    raise exception 'Atendimento: o cadastro da associação é usado só por ela.' using errcode = 'insufficient_privilege';
  end if;
  select p.nome into nome_dele from public.associacao_produtores p
   where p.id = new.associado_id and p.associacao_id = new.associacao_id;
  if nome_dele is null then
    raise exception 'Atendimento: produtor não encontrado no cadastro desta associação.' using errcode = 'insufficient_privilege';
  end if;
  new.produtor_nome := nome_dele;
  new.producer_id := null;
  new.settlement_id := null;
  if tg_op = 'INSERT' then new.created_by := auth.uid(); else new.created_by := case when new.created_by is null then null else old.created_by end; end if; -- nulo: acesso excluído
  return new;
end $$;
create trigger trg_atendimento_do_caderno before insert or update or delete on public.associacao_atendimentos
  for each row execute function public.fn_atendimento_do_caderno();

-- O CPF ou o dono de um produtor não muda de associação.
create or replace function public.fn_produtor_da_associacao() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.associacao_id <> old.associacao_id then
    raise exception 'Atendimento: o produtor não pode mudar de associação.' using errcode = 'insufficient_privilege';
  end if;
  new.created_by := old.created_by;
  new.updated_at := now();
  return new;
end $$;
create trigger trg_produtor_da_associacao before update on public.associacao_produtores
  for each row execute function public.fn_produtor_da_associacao();

create or replace function public.maquina_cedida_a_mim(_maquina uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.associacao_cessoes c
    where c.machinery_id = _maquina and c.associacao_id = public.minha_associacao())
$$;

-- A única janela para fora: só nomes, só o que é dela.
create or replace function public.opcoes_do_caderno() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'associacao', a.nome,
    'funcao', u.funcao,
    'servicos', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.name, 'ativo', coalesce(t.is_active, true)) order by t.name)
      from public.demand_types t where t.secretaria_id = a.secretaria_id
        and ((coalesce(t.is_active, true) and coalesce(t.category, '') <> 'entregas')
          or exists (select 1 from public.associacao_atendimentos x where x.demand_type_id = t.id and x.associacao_id = a.id and x.associado_id is not null))), '[]'::jsonb),
    'maquinas', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.name,
        'cedida', exists (select 1 from public.associacao_cessoes c where c.machinery_id = m.id and c.associacao_id = a.id and c.data_devolucao is null)) order by m.name)
      from public.machinery m where exists (select 1 from public.associacao_cessoes c where c.machinery_id = m.id and c.associacao_id = a.id)), '[]'::jsonb))
  from public.associacoes a
  join public.associacao_usuarios u on u.associacao_id = a.id and u.user_id = auth.uid()
  where a.id = public.minha_associacao()
$$;

revoke all on function public.eh_associacao(), public.minha_associacao(), public.maquina_cedida_a_mim(uuid), public.opcoes_do_caderno() from public, anon;
grant execute on function public.eh_associacao(), public.minha_associacao(), public.maquina_cedida_a_mim(uuid), public.opcoes_do_caderno() to authenticated, service_role;

-- ── Permissões das tabelas novas ─────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['associacao_usuarios', 'associacao_produtores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create index %I on public.%I (secretaria_id)', 'idx_' || t || '_secretaria', t);
    execute format('create policy isolamento_secretaria_select on public.%I as restrictive for select to authenticated using (secretaria_id in (select unnest(public.secretarias_visiveis())))', t);
    execute format('create policy isolamento_secretaria_insert on public.%I as restrictive for insert to authenticated with check (secretaria_id = (select public.minha_secretaria()))', t);
    execute format('create policy isolamento_secretaria_update on public.%I as restrictive for update to authenticated using (secretaria_id = (select public.minha_secretaria())) with check (secretaria_id = (select public.minha_secretaria()))', t);
    execute format('create policy isolamento_secretaria_delete on public.%I as restrictive for delete to authenticated using (secretaria_id = (select public.minha_secretaria()))', t);
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.fn_audit_log()', t);
  end loop;
end $$;

grant select on public.associacao_usuarios to authenticated;
grant all on public.associacao_usuarios, public.associacao_produtores to service_role;
create policy associacao_usuarios_select on public.associacao_usuarios for select to authenticated
  using (user_id = (select auth.uid()) or (select public.pode_gerir_associacoes(auth.uid())));

grant select, insert, update on public.associacao_produtores to authenticated;
create policy associacao_produtores_select on public.associacao_produtores for select to authenticated
  using (associacao_id = (select public.minha_associacao()) or (select public.pode_gerir_associacoes(auth.uid())));
create policy associacao_produtores_insert on public.associacao_produtores for insert to authenticated
  with check (associacao_id = (select public.minha_associacao()));
create policy associacao_produtores_update on public.associacao_produtores for update to authenticated
  using (associacao_id = (select public.minha_associacao())) with check (associacao_id = (select public.minha_associacao()));

-- Atendimentos: somam-se às regras da equipe, que não mudam.
create policy caderno_select on public.associacao_atendimentos for select to authenticated
  using (associado_id is not null and associacao_id = (select public.minha_associacao()));
create policy caderno_insert on public.associacao_atendimentos for insert to authenticated
  with check (associado_id is not null and associacao_id = (select public.minha_associacao())
    and (machinery_id is null or public.maquina_cedida_a_mim(machinery_id)));
create policy caderno_update on public.associacao_atendimentos for update to authenticated
  using (associado_id is not null and associacao_id = (select public.minha_associacao()))
  with check (associado_id is not null and associacao_id = (select public.minha_associacao())
    and (machinery_id is null or public.maquina_cedida_a_mim(machinery_id)));
create policy caderno_delete on public.associacao_atendimentos for delete to authenticated
  using (associado_id is not null and associacao_id = (select public.minha_associacao()));

-- ── BLOQUEIO POR PADRÃO ──────────────────────────────────────────────────────
-- Tabela nova no futuro precisa desta regra: o teste 50 barra a publicação sem ela.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and c.relname not in ('associacao_usuarios', 'associacao_produtores', 'associacao_atendimentos', 'profiles', 'user_roles')
  loop
    execute format('create policy bloqueia_associacao on public.%I as restrictive for all to authenticated
      using (not (select public.eh_associacao())) with check (not (select public.eh_associacao()))', t);
  end loop;
end $$;

-- Do próprio acesso ela só LÊ o dela (para o sistema saber quem entrou).
do $$
declare t text; dono text;
begin
  foreach t in array array['profiles', 'user_roles'] loop
    dono := case t when 'profiles' then 'id' else 'user_id' end;
    execute format('create policy bloqueia_associacao on public.%I as restrictive for select to authenticated using (%I = (select auth.uid()) or not (select public.eh_associacao()))', t, dono);
    execute format('create policy bloqueia_associacao_insert on public.%I as restrictive for insert to authenticated with check (not (select public.eh_associacao()))', t);
    execute format('create policy bloqueia_associacao_update on public.%I as restrictive for update to authenticated using (not (select public.eh_associacao()))', t);
    execute format('create policy bloqueia_associacao_delete on public.%I as restrictive for delete to authenticated using (not (select public.eh_associacao()))', t);
  end loop;
end $$;

create policy bloqueia_associacao_arquivos on storage.objects as restrictive for all to authenticated
  using (not (select public.eh_associacao())) with check (not (select public.eh_associacao()));

notify pgrst, 'reload schema';
