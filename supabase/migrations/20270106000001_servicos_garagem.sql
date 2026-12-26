-- Serviços: foto de cada serviço e os números de cada um em uma consulta. Nada do que existe muda.

-- A foto fica guardada em uma pasta com o código do serviço; o registro só guarda o caminho.
alter table public.demand_types add column if not exists foto_path text;
alter table public.demand_types drop constraint if exists demand_types_foto_na_pasta;
alter table public.demand_types add constraint demand_types_foto_na_pasta check (foto_path is null or foto_path like id::text || '/%');
comment on column public.demand_types.foto_path is 'Foto do serviço no armazenamento servico-fotos. Sem foto, a tela mostra o desenho.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('servico-fotos', 'servico-fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Só o escritório da mesma secretaria vê e envia. Trocar a foto grava um arquivo novo; ninguém altera um arquivo já enviado.
drop policy if exists servico_fotos_ver on storage.objects;
create policy servico_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'servico-fotos' and (select public.eh_escritorio())
         and exists (select 1 from public.demand_types d where d.id::text = split_part(objects.name, '/', 1) and d.secretaria_id = (select public.minha_secretaria())));
drop policy if exists servico_fotos_enviar on storage.objects;
create policy servico_fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'servico-fotos' and (select public.eh_escritorio())
         and exists (select 1 from public.demand_types d where d.id::text = split_part(objects.name, '/', 1) and d.secretaria_id = (select public.minha_secretaria())));
-- Excluir arquivo segue a regra das outras exclusões: Coordenador não exclui.
drop policy if exists servico_fotos_excluir on storage.objects;
create policy servico_fotos_excluir on storage.objects for delete to authenticated
  using (bucket_id = 'servico-fotos' and (select public.eh_admin_pleno())
         and exists (select 1 from public.demand_types d where d.id::text = split_part(objects.name, '/', 1) and d.secretaria_id = (select public.minha_secretaria())));

create or replace function public.servicos_resumo(_fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with tipo as materialized (select d.* from public.demand_types d where (select public.eh_escritorio())),
ano as (select extract(year from now() at time zone _fuso)::int as este),
s as materialized (
  select x.demand_type_id, count(*) filter (where x.status = 'completed' and extract(year from x.completed_at at time zone _fuso) = (select este from ano)) as feitos,
         count(*) filter (where x.status in ('pending', 'proximo')) as esperando, count(*) filter (where x.status = 'in_progress') as execucao,
         round(avg(x.worked_hours) filter (where x.status = 'completed' and x.worked_hours > 0 and extract(year from x.completed_at at time zone _fuso) = (select este from ano)), 1) as horas,
         max((x.completed_at at time zone _fuso)::date) filter (where x.status = 'completed') as ultimo
    from public.services x group by 1
),
e as materialized (
  select x.demand_type_id, count(*) filter (where x.status = 'completed' and extract(year from x.completed_at at time zone _fuso) = (select este from ano)) as feitos,
         count(*) filter (where x.status = 'pending') as esperando, max((x.completed_at at time zone _fuso)::date) filter (where x.status = 'completed') as ultimo
    from public.deliveries x group by 1
),
-- Operador sem nenhum serviço marcado pode fazer todos: a mesma regra da fila de atendimentos.
op as materialized (
  select p.id, p.name, exists (select 1 from public.operator_demand_types o where o.operator_id = p.id) as restrito
    from public.profiles p where exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'operator' and r.is_active)
)
select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.name, 'descricao', nullif(btrim(t.description), ''), 'grupo', t.category, 'maquina', t.operation_type,
         'ligado', coalesce(t.is_active, true), 'distancia', coalesce(t.charges_fuel_by_distance, false), 'foto', t.foto_path,
         'feitos', case when t.category = 'entregas' then coalesce(e.feitos, 0) else coalesce(s.feitos, 0) end,
         'esperando', case when t.category = 'entregas' then coalesce(e.esperando, 0) else coalesce(s.esperando, 0) end,
         'execucao', case when t.category = 'entregas' then 0 else coalesce(s.execucao, 0) end,
         'horas', case when t.category = 'entregas' then null else s.horas end,
         'ultimo', case when t.category = 'entregas' then e.ultimo else s.ultimo end,
         'operadores', (select coalesce(jsonb_agg(o.name order by o.name), '[]'::jsonb) from op o
                         where not o.restrito or exists (select 1 from public.operator_demand_types m where m.operator_id = o.id and m.demand_type_id = t.id)),
         -- O banco já recusa excluir um serviço usado; aqui a tela fica sabendo antes.
         'em_uso', s.demand_type_id is not null or e.demand_type_id is not null or exists (select 1 from public.delivery_lots l where l.demand_type_id = t.id)
                   or exists (select 1 from public.associacao_atendimentos a where a.demand_type_id = t.id) or exists (select 1 from public.producer_demands q where q.demand_type_id = t.id))
       order by t.name, t.id), '[]'::jsonb)
  from tipo t left join s on s.demand_type_id = t.id left join e on e.demand_type_id = t.id
$$;
revoke all on function public.servicos_resumo(text) from public, anon;
grant execute on function public.servicos_resumo(text) to authenticated, service_role;

notify pgrst, 'reload schema';
