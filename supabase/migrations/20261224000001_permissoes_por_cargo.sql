-- Permissões por cargo: o banco segue a mesma regra que as telas.
--   admin pleno  = equipe interna, menos Coordenador e Assistente de Campo
--   escritório   = equipe interna, menos Assistente de Campo
--   operador     = inicia e finaliza atendimentos
--   motorista    = só "Minhas viagens"
-- Conta desativada não lê nem grava. Nenhuma tela muda.

-- ─── 1. Quem é quem (um lugar só) ───────────────────────────────────────────
create or replace function public.conta_ativa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and is_active)
$$;

create or replace function public.eh_escritorio() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur left join public.profiles p on p.id = ur.user_id
     where ur.user_id = auth.uid() and ur.role = 'admin' and ur.is_active
       and coalesce(p.job_title, '') <> 'Assistente de Campo')
$$;

create or replace function public.eh_admin_pleno() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur left join public.profiles p on p.id = ur.user_id
     where ur.user_id = auth.uid() and ur.role = 'admin' and ur.is_active
       and coalesce(p.job_title, '') not in ('Coordenador', 'Assistente de Campo'))
$$;

revoke all on function public.conta_ativa(), public.eh_escritorio(), public.eh_admin_pleno() from public, anon;
grant execute on function public.conta_ativa(), public.eh_escritorio(), public.eh_admin_pleno() to authenticated, service_role;

-- As funções que já existiam passam a exigir conta ativa.
create or replace function public.pode_gerir_associacoes(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.user_roles ur left join public.profiles p on p.id = ur.user_id
     where ur.user_id = _uid and ur.role = 'admin' and ur.is_active
       and coalesce(p.job_title, '') <> 'Assistente de Campo')
$$;
create or replace function public.pode_gerir_oficios(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$ select public.pode_gerir_associacoes(_uid) $$;
create or replace function public.pode_aprovar_viagem(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$ select public.pode_gerir_associacoes(_uid) $$;

-- ─── 2. Leitura: só conta ativa da equipe ───────────────────────────────────
alter policy "Demand types viewable by authenticated" on public.demand_types using ((select public.conta_ativa()));
alter policy "Fuel usage viewable by authenticated" on public.fuel_usage using ((select public.conta_ativa()));
alter policy "Glebas viewable by authenticated" on public.glebas using ((select public.conta_ativa()));
alter policy "Locations viewable by authenticated" on public.locations using ((select public.conta_ativa()));
alter policy "Machinery refuels viewable by authenticated" on public.machinery_refuels using ((select public.conta_ativa()));
alter policy "Machinery viewable by authenticated" on public.machinery using ((select public.conta_ativa()));
alter policy "Maintenance viewable by authenticated" on public.machinery_maintenance using ((select public.conta_ativa()));
alter policy "Settlements viewable by authenticated" on public.settlements using ((select public.conta_ativa()));
alter policy "Fleet documents readable by authenticated" on public.fleet_documents using ((select public.has_role(auth.uid(), 'admin')));
alter policy app_counters_select on public.app_counters using ((select public.eh_escritorio()));
-- Nomes da equipe: escritório e operadores (cada um continua vendo o próprio cadastro).
alter policy "Authenticated users can view profiles" on public.profiles
  using ((select public.has_role(auth.uid(), 'admin')) or (select public.has_role(auth.uid(), 'operator')));

-- ─── 3. Usuários e cargos ───────────────────────────────────────────────────
alter policy "Admins can manage roles" on public.user_roles
  using ((select public.eh_admin_pleno())) with check ((select public.eh_admin_pleno()));
alter policy "Users can update own profile" on public.profiles
  using (auth.uid() = id and (select public.conta_ativa())) with check (auth.uid() = id);
alter policy "Admins can update all profiles" on public.profiles
  using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()));

create or replace function public.fn_block_coordenador_jobtitle() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  -- Sem usuário logado = função manage-users ou manutenção.
  if auth.uid() is not null and not public.eh_admin_pleno() then
    if new.job_title is distinct from old.job_title then
      raise exception 'Coordenadores não podem alterar funções.' using errcode = 'check_violation';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Coordenadores não podem alterar o e-mail do cadastro.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

-- Excluir registros: só admin pleno (antes, a regra citava só o Coordenador).
create or replace function public.fn_block_coordenador_delete() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
              where ur.user_id = auth.uid() and ur.role = 'admin'
                and p.job_title in ('Coordenador', 'Assistente de Campo')) then
    raise exception 'Coordenadores não podem excluir registros.' using errcode = 'check_violation';
  end if;
  return old;
end $$;
drop trigger if exists trg_block_coord_del_producer_properties on public.producer_properties;
create trigger trg_block_coord_del_producer_properties before delete on public.producer_properties
  for each row execute function public.fn_block_coordenador_delete();
drop trigger if exists trg_block_coord_del_service_photos on public.service_photos;
create trigger trg_block_coord_del_service_photos before delete on public.service_photos
  for each row execute function public.fn_block_coordenador_delete();

-- Unificar cadastros: mesma regra da tela (admin pleno).
do $$
declare f text; def text; nova text;
begin
  foreach f in array array['public.unificar_produtores(uuid,uuid)', 'public.desfazer_unificacao(uuid)'] loop
    def := pg_get_functiondef(f::regprocedure);
    nova := replace(def, 'OR public.is_coordenador(auth.uid())', 'OR NOT public.eh_admin_pleno()');
    if nova = def then raise exception 'regra de % não encontrada', f; end if;
    execute nova;
  end loop;
end $$;

-- ─── 4. Assistente de Campo: consulta e registra abastecimento ──────────────
do $$
declare t text;
begin
  foreach t in array array[
    'demand_types','fuel_usage','glebas','locations','machinery','machinery_maintenance','service_photos',
    'producer_demands','producers','producer_properties','producer_property_photos','services','settlements',
    'driver_licenses','fleet_documents','deliveries','delivery_items','delivery_lots','delivery_documents',
    'patrimony','patrimony_transfers','responsible_technicians','operator_demand_types','operator_glebas',
    'operator_machinery','operator_settlements','condutores','multas','termos_responsabilidade',
    'urb_categorias','urb_modelos'] loop
    execute format('create policy assistente_so_consulta_insert on public.%I as restrictive for insert to authenticated
      with check ((select public.eh_escritorio()) or (select public.has_role(auth.uid(), ''operator'')))', t);
    execute format('create policy assistente_so_consulta_update on public.%I as restrictive for update to authenticated
      using ((select public.eh_escritorio()) or (select public.has_role(auth.uid(), ''operator'')))', t);
    execute format('create policy assistente_so_consulta_delete on public.%I as restrictive for delete to authenticated
      using ((select public.eh_escritorio()) or (select public.has_role(auth.uid(), ''operator'')))', t);
  end loop;
  -- Só o escritório lê e grava.
  foreach t in array array['sefaz_producers','sefaz_services','sefaz_comprovantes','backup_unificacao_produtores'] loop
    execute format('create policy so_escritorio on public.%I as restrictive for all to authenticated
      using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()))', t);
  end loop;
end $$;
create policy assistente_so_consulta_update on public.machinery_refuels as restrictive for update to authenticated using ((select public.eh_escritorio()));
create policy assistente_so_consulta_delete on public.machinery_refuels as restrictive for delete to authenticated using ((select public.eh_escritorio()));

-- CPF: só o escritório.
create or replace function public.admin_producer_cpfs() returns table(id uuid, cpf text)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.cpf from public.producers p where (select public.eh_escritorio())
$$;
create or replace function public.admin_profile_cpfs() returns table(id uuid, cpf text)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.cpf from public.profiles p where (select public.eh_escritorio())
$$;

-- ─── 5. Operador: inicia e finaliza; não edita cadastros ────────────────────
drop policy if exists "Operators can create services" on public.services;

alter policy admin_operator_insert_deliveries on public.deliveries with check ((select public.eh_escritorio()));
alter policy admin_operator_update_deliveries on public.deliveries using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()));
alter policy admin_operator_delete_deliveries on public.deliveries using ((select public.eh_escritorio()));
alter policy admin_operator_insert_delivery_items on public.delivery_items with check ((select public.eh_escritorio()));
alter policy admin_operator_update_delivery_items on public.delivery_items using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()));
alter policy admin_operator_delete_delivery_items on public.delivery_items using ((select public.eh_escritorio()));
alter policy admin_operator_insert_delivery_lots on public.delivery_lots with check ((select public.eh_escritorio()));
alter policy admin_operator_update_delivery_lots on public.delivery_lots using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()));
alter policy admin_operator_select_patrimony on public.patrimony using ((select public.has_role(auth.uid(), 'admin')));
alter policy admin_operator_insert_patrimony on public.patrimony with check ((select public.eh_escritorio()));
alter policy admin_operator_update_patrimony on public.patrimony using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()));
alter policy patrimony_transfers_select on public.patrimony_transfers using ((select public.has_role(auth.uid(), 'admin')));
alter policy admin_operator_responsible_technicians on public.responsible_technicians
  using ((select public.has_role(auth.uid(), 'admin'))) with check ((select public.has_role(auth.uid(), 'admin')));

-- Campos do atendimento por cargo. O nome começa com "a_" para rodar antes dos
-- outros gatilhos: confere só o que a pessoa mandou.
-- DAM marcada como paga pelo Coordenador fica EM REVISÃO: só vira "paga" (e só
-- conta no arrecadado) quando Secretário, Diretor de Campo ou Supervisor confirma.
alter table public.services
  add column if not exists dam_revisao_em timestamptz,
  add column if not exists dam_revisao_por uuid,
  add column if not exists dam_revisao_pago_em date;
comment on column public.services.dam_revisao_em is 'Coordenador informou que a DAM foi paga; aguarda confirmação. Nulo = nada a revisar.';
comment on column public.services.dam_revisao_por is 'Quem informou o pagamento.';
comment on column public.services.dam_revisao_pago_em is 'Data de pagamento informada.';

create or replace function public.trg_services_campos_por_cargo() returns trigger
language plpgsql set search_path to 'public' as $$
declare
  -- O que o aplicativo do operador grava (useOperatorQueue.ts) e a ordem da fila.
  do_operador constant text[] := array['status','started_at','operator_id','latitude','longitude','loaded_at',
    'delivered_at','completed_at','sync_status','position','updated_at'];
begin
  if auth.uid() is null or public.eh_admin_pleno() then
    if new.dam_paid then -- confirmou: usa a data informada se não disse outra
      new.dam_paid_at := coalesce(new.dam_paid_at, new.dam_revisao_pago_em);
      new.dam_revisao_em := null; new.dam_revisao_por := null; new.dam_revisao_pago_em := null;
    end if;
    return new;
  end if;

  if public.eh_escritorio() then -- Coordenador: tudo, menos confirmar pagamento da DAM e restituição
    if tg_op = 'INSERT' then
      if new.dam_value is not null or new.comunicado_emitido then
        raise exception 'Coordenadores não podem registrar valor ou comunicado da DAM.' using errcode = 'check_violation';
      end if;
      new.dam_revisao_em := null; new.dam_revisao_por := null; new.dam_revisao_pago_em := null;
      if new.dam_paid then
        new.dam_revisao_em := now(); new.dam_revisao_por := auth.uid();
        new.dam_revisao_pago_em := coalesce(new.dam_paid_at, current_date);
        new.dam_paid := false; new.dam_paid_at := null;
      end if;
      return new;
    end if;

    if new.dam_value is distinct from old.dam_value or new.comunicado_emitido is distinct from old.comunicado_emitido then
      raise exception 'Coordenadores não podem alterar valor ou comunicado da DAM.' using errcode = 'check_violation';
    end if;
    if old.dam_paid then
      if not coalesce(new.dam_paid, false) or new.dam_paid_at is distinct from old.dam_paid_at
         or new.dam_receipt_url is distinct from old.dam_receipt_url then
        raise exception 'Coordenadores não podem alterar uma DAM já confirmada como paga.' using errcode = 'check_violation';
      end if;
    elsif new.dam_paid then -- informou o pagamento: vai para revisão
      new.dam_revisao_em := coalesce(old.dam_revisao_em, now());
      new.dam_revisao_por := coalesce(old.dam_revisao_por, auth.uid());
      new.dam_revisao_pago_em := coalesce(new.dam_paid_at, old.dam_revisao_pago_em, current_date);
      new.dam_paid := false; new.dam_paid_at := old.dam_paid_at;
    elsif new.dam_revisao_em is null then -- desistiu de informar
      new.dam_revisao_por := null; new.dam_revisao_pago_em := null;
    else -- mexeu em outra coisa: a revisão continua como estava
      new.dam_revisao_em := old.dam_revisao_em; new.dam_revisao_por := old.dam_revisao_por;
      new.dam_revisao_pago_em := old.dam_revisao_pago_em;
    end if;
    if new.restituicao_status is distinct from old.restituicao_status
      and 'confirmada' in (coalesce(new.restituicao_status, ''), coalesce(old.restituicao_status, '')) then
      raise exception 'Coordenadores não podem confirmar ou desfazer restituição.' using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and public.has_role(auth.uid(), 'operator') then
    if (to_jsonb(new) - do_operador) is distinct from (to_jsonb(old) - do_operador) then
      raise exception 'Operadores só iniciam e finalizam atendimentos.' using errcode = 'insufficient_privilege';
    end if;
    if new.status is distinct from old.status and new.status not in ('in_progress', 'completed') then
      raise exception 'Operadores só iniciam e finalizam atendimentos.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists a_services_campos_por_cargo on public.services;
create trigger a_services_campos_por_cargo before insert or update on public.services
  for each row execute function public.trg_services_campos_por_cargo();

-- Ordem da fila: escritório em toda a secretaria; operador só no que aparece na fila dele.
create or replace function public.batch_update_service_positions(updates jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  item jsonb;
  escritorio boolean := public.eh_escritorio();
  operador boolean := public.has_role(auth.uid(), 'operator');
begin
  if not (escritorio or operador) then
    raise exception 'Sem permissão para mudar a ordem.' using errcode = 'insufficient_privilege';
  end if;
  for item in select * from jsonb_array_elements(updates) loop
    update public.services s
       set position = (item->>'position')::int, updated_at = now()
     where s.id = (item->>'id')::uuid
       and s.secretaria_id = public.minha_secretaria()
       and (escritorio
         or s.operator_id = auth.uid()
         or (s.status in ('pending', 'proximo')
             and public.operator_shares_service(auth.uid(), s.settlement_id, s.demand_type_id, s.producer_id, s.property_id)));
  end loop;
end $$;

-- Número do comunicado da DAM: só quem emite.
create or replace function public.next_comunicado_dam() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v integer;
begin
  if not public.eh_admin_pleno() then
    raise exception 'Coordenadores não podem emitir o comunicado da DAM.' using errcode = 'insufficient_privilege';
  end if;
  update public.app_counters set value = value + 1 where key = 'comunicado_dam' returning value into v;
  return v;
end $$;

-- Funções internas: nada disso é chamado sem login.
revoke execute on function public.next_comunicado_dam(), public.batch_update_service_positions(jsonb),
  public.bootstrap_first_admin(uuid), public.encrypt_cpf(text), public.decrypt_cpf(bytea),
  public.admin_producer_cpfs(), public.admin_profile_cpfs() from public, anon;
grant execute on function public.next_comunicado_dam(), public.batch_update_service_positions(jsonb),
  public.bootstrap_first_admin(uuid), public.encrypt_cpf(text), public.decrypt_cpf(bytea),
  public.admin_producer_cpfs(), public.admin_profile_cpfs() to authenticated, service_role;

-- ─── 6. Arquivos ────────────────────────────────────────────────────────────
drop policy if exists dam_receipts_select on storage.objects;
create policy dam_receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'dam-receipts' and (select public.eh_escritorio()));
drop policy if exists dam_receipts_insert on storage.objects;
create policy dam_receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'dam-receipts' and (select public.eh_escritorio()));
drop policy if exists dam_receipts_delete_admin on storage.objects;
create policy dam_receipts_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'dam-receipts' and (select public.eh_admin_pleno()));

drop policy if exists fleet_docs_select on storage.objects;
create policy fleet_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'fleet-docs' and (select public.has_role(auth.uid(), 'admin')));

-- A leitura pública das imagens do patrimônio continua como está.
drop policy if exists "patrimony-images: authenticated upload" on storage.objects;
create policy "patrimony-images: authenticated upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'patrimony-images' and (select public.eh_escritorio()));
drop policy if exists "patrimony-images: authenticated update" on storage.objects;
create policy "patrimony-images: authenticated update" on storage.objects for update to authenticated
  using (bucket_id = 'patrimony-images' and (select public.eh_escritorio()));
drop policy if exists "patrimony-images: authenticated delete" on storage.objects;
create policy "patrimony-images: authenticated delete" on storage.objects for delete to authenticated
  using (bucket_id = 'patrimony-images' and (select public.eh_escritorio()));

-- Foto de perfil: cada um troca a sua; o escritório cuida das demais.
drop policy if exists avatars_select on storage.objects;
create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (select public.conta_ativa()));
drop policy if exists avatars_insert on storage.objects;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (select public.conta_ativa()));
drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (select public.conta_ativa()) and (owner = (select auth.uid()) or (select public.eh_escritorio())));
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select public.conta_ativa()) and (owner = (select auth.uid()) or (select public.eh_escritorio())));

-- Fotos do atendimento: o celular reenvia a PRÓPRIA foto quando o sinal cai no
-- meio; a foto de outra pessoa só o escritório substitui.
drop policy if exists "Operators and admins can update photos" on storage.objects;
create policy "Operators and admins can update photos" on storage.objects for update to authenticated
  using (bucket_id = 'service-photos' and ((select public.eh_escritorio())
    or (owner = (select auth.uid()) and ((select public.has_role(auth.uid(), 'operator')) or (select public.has_role(auth.uid(), 'admin'))))));
drop policy if exists "Admins can delete photos" on storage.objects;
create policy "Admins can delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'service-photos' and (select public.eh_escritorio()));
