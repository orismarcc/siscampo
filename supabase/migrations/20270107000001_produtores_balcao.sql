-- Produtores: para onde cada um distribui, a lista com a situação de cada um e a proteção do histórico.

-- 1. Para onde distribui (se quiser informar). Vazio = não informado.
alter table public.producers add column if not exists distribui text[];
alter table public.producers add column if not exists distribui_outro text;
alter table public.producers drop constraint if exists producers_distribui_ok;
alter table public.producers add constraint producers_distribui_ok check (
  distribui is null or (cardinality(distribui) > 0 and array_position(distribui, null) is null
    and distribui <@ array['mercados', 'feiras', 'pnae', 'consumo_proprio', 'outro']));
alter table public.producers drop constraint if exists producers_distribui_outro_ok;
alter table public.producers add constraint producers_distribui_outro_ok check (
  distribui_outro is null or (coalesce('outro' = any (distribui), false) and char_length(distribui_outro) between 1 and 60));
comment on column public.producers.distribui is 'Para onde o produtor distribui: mercados, feiras, pnae, consumo_proprio, outro.';
comment on column public.producers.distribui_outro is 'Qual é o outro destino, quando "outro" está marcado.';
-- Nesta tabela a leitura é liberada coluna por coluna, para o CPF ficar de fora.
grant select (distribui, distribui_outro) on public.producers to authenticated;

-- 2. Quem tem atendimento ou entrega não pode ser excluído: antes, tudo ia embora junto.
--    Unificar continua igual, porque passa tudo para o outro cadastro antes de remover.
alter table public.services drop constraint if exists services_producer_id_fkey;
alter table public.services add constraint services_producer_id_fkey foreign key (producer_id) references public.producers (id);
alter table public.deliveries drop constraint if exists deliveries_producer_id_fkey;
alter table public.deliveries add constraint deliveries_producer_id_fkey foreign key (producer_id) references public.producers (id);

-- 3. Unificar também leva "para onde distribui" quando o principal não tem; desfazer devolve.
do $patch$
declare d text; n text;
begin
  d := replace(pg_get_functiondef('public.unificar_produtores(uuid,uuid)'::regprocedure), chr(13), '');
  if d not like '%distribui%' then
    n := replace(d, '  INSERT INTO public.backup_unificacao_produtores (', $x$  IF m.distribui IS NULL AND r.distribui IS NOT NULL THEN
    v_preenchidos := v_preenchidos || jsonb_build_object('distribui', NULL, 'distribui_outro', NULL);
    UPDATE public.producers SET distribui = r.distribui, distribui_outro = r.distribui_outro WHERE id = _manter;
  END IF;

  INSERT INTO public.backup_unificacao_produtores ($x$);
    if n = d then raise exception 'unificar_produtores mudou: confira antes de aplicar'; end if;
    execute n;
  end if;
  d := replace(pg_get_functiondef('public.desfazer_unificacao(uuid)'::regprocedure), chr(13), '');
  if d not like '%distribui%' then
    n := replace(d, $x$THEN 'numeric' ELSE 'text' END$x$, $x$THEN 'numeric' WHEN k = 'distribui' THEN 'text[]' ELSE 'text' END$x$);
    -- O complemento só existe com "outro" marcado: os dois voltam juntos.
    n := replace(n, '  FOR k IN SELECT jsonb_object_keys(', $x$  IF (b.movidos -> 'preenchidos') ? 'distribui' THEN
    UPDATE public.producers SET distribui = NULL, distribui_outro = NULL WHERE id = b.manter_id;
  END IF;
  FOR k IN SELECT jsonb_object_keys($x$);
    if n not like $x$%'text[]'%$x$ or n not like $x$%? 'distribui'%$x$ then raise exception 'desfazer_unificacao mudou: confira antes de aplicar'; end if;
    execute n;
  end if;
end $patch$;

-- 4. A lista da tela: situação de cada produtor e os quadros do alto, em uma consulta.
--    Roda com a permissão de quem chama. A busca é a mesma de produtores_pagina.
create or replace function public.produtores_balcao(_filtros jsonb default '{}', _limite integer default 24, _fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with f as materialized (
  select coalesce(_filtros->>'busca', '') as busca,
         public.texto_busca(_filtros->>'busca') as busca_texto,
         regexp_replace(coalesce(_filtros->>'busca', ''), '[^0-9]', '', 'g') as busca_numeros,
         nullif(_filtros->>'assentamento', '')::uuid as assentamento,
         nullif(_filtros->>'gleba', '')::uuid as gleba,
         nullif(_filtros->>'distribui', '') as distribui,
         nullif(_filtros->>'quadro', '') as quadro,
         coalesce(_filtros->>'ordem', '') = 'novos' as novos,
         case when jsonb_typeof(_filtros->'ids') = 'array' then array(select jsonb_array_elements_text(_filtros->'ids')::uuid) end as ids,
         extract(year from now() at time zone _fuso)::int as este_ano
),
pelo_cpf as materialized (
  select c.id from public.admin_producer_cpfs() c, f
   where f.busca <> ''
     and (strpos(c.cpf, f.busca) > 0
       or (length(f.busca_numeros) >= 3 and strpos(regexp_replace(c.cpf, '[^0-9]', '', 'g'), f.busca_numeros) > 0))
),
base as materialized (
  select p.id, p.name, p.phone, p.location_name, p.created_at, p.settlement_id, p.gleba_id
    from public.producers p, f
   where (f.ids is null or p.id = any (f.ids))
     and (f.assentamento is null or p.settlement_id = f.assentamento)
     and (f.gleba is null or p.gleba_id = f.gleba)
     and (f.distribui is null or f.distribui = any (p.distribui))
     and (f.busca = ''
       or strpos(public.texto_busca(p.name), f.busca_texto) > 0
       or (f.busca_numeros <> '' and strpos(regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g'), f.busca_numeros) > 0)
       or p.id in (select id from pelo_cpf))
),
s as materialized (
  select x.producer_id, count(*) filter (where x.status in ('pending', 'proximo', 'in_progress'))::int as abertos,
         max(extract(year from x.completed_at at time zone _fuso)::int) filter (where x.status = 'completed') as ultimo_ano,
         bool_or(x.status = 'completed') as feito,
         -- O que aparece no cartão: o que está em execução, depois o próximo da fila, depois quem espera há mais tempo.
         (array_agg(jsonb_build_object('estado', x.status, 'servico', d.name)
            order by case x.status when 'in_progress' then 0 when 'proximo' then 1 else 2 end, x.scheduled_date, x.id)
            filter (where x.status in ('pending', 'proximo', 'in_progress')))[1] as aberto
    from public.services x left join public.demand_types d on d.id = x.demand_type_id
   where x.producer_id in (select id from base) group by 1
),
e as materialized (
  select x.producer_id, bool_or(x.status = 'completed') as feita from public.deliveries x where x.producer_id in (select id from base) group by 1
),
b as materialized (
  select base.*, s.aberto, coalesce(s.abertos, 0) as abertos, s.ultimo_ano, coalesce(e.feita, false) as so_entrega,
         s.producer_id is null and e.producer_id is null as sem_historico,
         coalesce(s.abertos, 0) > 0 as esperando, coalesce(s.ultimo_ano = f.este_ano, false) as no_ano,
         not coalesce(s.feito, false) and not coalesce(e.feita, false) as nunca
    from base cross join f left join s on s.producer_id = base.id left join e on e.producer_id = base.id
),
lista as materialized (
  select b.*, row_number() over (order by array_position(f.ids, b.id), (f.busca_texto <> '' and strpos(public.texto_busca(b.name), f.busca_texto) = 1) desc,
           case when f.novos then b.created_at end desc nulls last, b.name, b.id) as n
    from b, f
   where f.quadro is null or case f.quadro when 'esperando' then b.esperando when 'no_ano' then b.no_ano when 'nunca' then b.nunca else false end
)
select jsonb_build_object(
  'total', (select count(*) from lista),
  'quadros', (select jsonb_build_object('todos', count(*), 'esperando', count(*) filter (where esperando), 'no_ano', count(*) filter (where no_ano), 'nunca', count(*) filter (where nunca)) from b),
  'itens', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.name, 'telefone', nullif(btrim(l.phone), ''), 'lugar', t.name, 'gleba', g.name, 'localidade', nullif(btrim(l.location_name), ''),
      'aberto', l.aberto, 'abertos', l.abertos, 'ultimo_ano', l.ultimo_ano, 'entrega', l.so_entrega, 'sem_historico', l.sem_historico) order by l.n)
    from lista l left join public.settlements t on t.id = l.settlement_id left join public.glebas g on g.id = l.gleba_id where _limite is null or l.n <= _limite), '[]'::jsonb)
)
$$;
revoke all on function public.produtores_balcao(jsonb, integer, text) from public, anon;
grant execute on function public.produtores_balcao(jsonb, integer, text) to authenticated, service_role;

notify pgrst, 'reload schema';
