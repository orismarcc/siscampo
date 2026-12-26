-- Indicações: quem indica atendimentos (vereadores, por exemplo), o campo no atendimento
-- e os números de cada colaborador em uma consulta. Só acrescenta: nada do que existe muda.
create table if not exists public.indicadores (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(trim(nome)) > 0),
  funcao        text not null default 'Vereador(a)',
  cargo         text,
  partido       text,
  telefone      text,
  email         text,
  nascimento    date,
  naturalidade  text,
  biografia     text,
  link          text check (link is null or link ~ '^https://'),
  foto_url      text,
  is_active     boolean not null default true,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict
);
create index if not exists idx_indicadores_secretaria on public.indicadores (secretaria_id);
create unique index if not exists indicadores_nome_unico on public.indicadores (secretaria_id, lower(trim(nome)));

-- Toda a equipe interna vê; o Assistente de Campo só consulta; operador e motorista não veem.
alter table public.indicadores enable row level security;
create policy indicadores_select on public.indicadores for select to authenticated using ((select public.has_role(auth.uid(), 'admin'::app_role)));
create policy indicadores_insert on public.indicadores for insert to authenticated with check ((select public.eh_escritorio()));
create policy indicadores_update on public.indicadores for update to authenticated using ((select public.eh_escritorio())) with check ((select public.eh_escritorio()));
create policy indicadores_delete on public.indicadores for delete to authenticated using ((select public.eh_escritorio()));
create policy isolamento_secretaria_select on public.indicadores as restrictive for select to authenticated using (secretaria_id in (select unnest(public.secretarias_visiveis())));
create policy isolamento_secretaria_insert on public.indicadores as restrictive for insert to authenticated with check (secretaria_id = (select public.minha_secretaria()));
create policy isolamento_secretaria_update on public.indicadores as restrictive for update to authenticated using (secretaria_id = (select public.minha_secretaria())) with check (secretaria_id = (select public.minha_secretaria()));
create policy isolamento_secretaria_delete on public.indicadores as restrictive for delete to authenticated using (secretaria_id = (select public.minha_secretaria()));
revoke all on public.indicadores from anon, authenticated;
grant select, insert, update, delete on public.indicadores to authenticated;
grant all on public.indicadores to service_role;

create trigger trg_audit_indicadores after insert or update or delete on public.indicadores for each row execute function public.fn_audit_log();
create trigger trg_block_coord_del_indicadores before delete on public.indicadores for each row execute function public.fn_block_coordenador_delete();
create trigger update_indicadores_updated_at before update on public.indicadores for each row execute function public.update_updated_at_column();

-- Quem já indicou alguém não pode ser apagado, só desativado: o histórico fica.
alter table public.services add column if not exists indicado_por uuid references public.indicadores (id) on delete restrict;
create index if not exists idx_services_indicado_por on public.services (indicado_por) where indicado_por is not null;
comment on column public.services.indicado_por is 'Quem indicou o atendimento (opcional). O operador não pode mudar: trg_services_campos_por_cargo.';

-- Números de cada operador, técnico e de quem indica. Só a equipe interna recebe.
create or replace function public.colaboradores_resumo(_fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with s as materialized (
  select x.operator_id, x.responsible_technician_id, x.indicado_por, x.status, x.settlement_id, d.name as tipo,
         coalesce(x.worked_hours, 0) as horas, coalesce((x.completed_at at time zone _fuso)::date, x.scheduled_date::date) as dia
    from public.services x left join public.demand_types d on d.id = x.demand_type_id
   where (select public.has_role(auth.uid(), 'admin'::app_role))
),
linhas as (
  select 'operadores' as grupo, operator_id as quem, status, settlement_id, tipo, horas, dia from s where operator_id is not null
  union all select 'tecnicos', responsible_technician_id, status, settlement_id, tipo, horas, dia from s where responsible_technician_id is not null
  union all select 'indicadores', indicado_por, status, settlement_id, tipo, horas, dia from s where indicado_por is not null
),
numeros as (
  select grupo, quem, count(*) filter (where status = 'completed') as feitos, count(*) filter (where status = 'in_progress') as execucao,
         count(*) filter (where status in ('pending', 'proximo')) as esperando, count(*) filter (where status = 'cancelled') as cancelados,
         coalesce(sum(horas) filter (where status = 'completed'), 0) as horas, count(distinct dia) filter (where status = 'completed') as dias,
         count(distinct settlement_id) filter (where status = 'completed') as lugares, max(dia) filter (where status = 'completed') as ultimo
    from linhas group by grupo, quem
),
tipos as (
  select grupo, quem, jsonb_agg(jsonb_build_object('nome', tipo, 'total', n) order by n desc, tipo) as tipos
    from (select grupo, quem, coalesce(tipo, 'Sem serviço') as tipo, count(*) as n from linhas where status = 'completed' group by 1, 2, 3) t group by grupo, quem
),
prontos as (
  select n.grupo, jsonb_object_agg(n.quem, jsonb_build_object('feitos', n.feitos, 'execucao', n.execucao, 'esperando', n.esperando, 'cancelados', n.cancelados,
         'horas', n.horas, 'dias', n.dias, 'lugares', n.lugares, 'ultimo', n.ultimo, 'tipos', coalesce(t.tipos, '[]'::jsonb))) as dados
    from numeros n left join tipos t on t.grupo = n.grupo and t.quem = n.quem group by n.grupo
)
select jsonb_build_object('operadores', '{}'::jsonb, 'tecnicos', '{}'::jsonb, 'indicadores', '{}'::jsonb) || coalesce((select jsonb_object_agg(grupo, dados) from prontos), '{}'::jsonb)
$$;
revoke all on function public.colaboradores_resumo(text) from public, anon;
grant execute on function public.colaboradores_resumo(text) to authenticated, service_role;
