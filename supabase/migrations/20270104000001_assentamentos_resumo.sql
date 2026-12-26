-- Assentamentos: os números de cada lugar em uma consulta e a lista de quem ainda não foi atendido.
-- Só leitura: soma o que a pessoa já pode ver (as regras do banco valem). Nada do que existe muda.

-- Produtor atendido = tem ao menos um serviço finalizado, em qualquer lugar. Quem só recebeu entrega vai à parte.
create or replace function public.assentamentos_resumo(_fuso text default 'America/Cuiaba')
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with lugar as materialized (
  select id, name, created_at from public.settlements where (select public.has_role(auth.uid(), 'admin'::app_role))
),
s as materialized (
  select x.producer_id, x.settlement_id, x.status, x.scheduled_date::date as pedido, (x.completed_at at time zone _fuso)::date as fim, d.name as tipo, d.category as categoria
    from public.services x left join public.demand_types d on d.id = x.demand_type_id
   where x.status <> 'cancelled' and d.category is distinct from 'entregas'
),
e as materialized (select producer_id, settlement_id from public.deliveries where status = 'completed'),
atendido as materialized (select distinct producer_id from s where status = 'completed' and producer_id is not null),
recebeu as materialized (select distinct producer_id from e where producer_id is not null),
gente as (
  select p.settlement_id, count(*) as produtores, count(a.producer_id) as atendidos, count(*) filter (where a.producer_id is null and r.producer_id is not null) as so_entrega
    from public.producers p left join atendido a on a.producer_id = p.id left join recebeu r on r.producer_id = p.id group by 1
),
servico as (
  select settlement_id, count(*) filter (where status = 'completed') as feitos, count(*) filter (where status = 'completed' and categoria = 'patrulha_mecanizada') as patrulha,
         count(*) filter (where status = 'in_progress') as execucao, count(*) filter (where status in ('pending', 'proximo')) as esperando,
         min(pedido) filter (where status in ('pending', 'proximo')) as desde, max(fim) filter (where status = 'completed') as ultimo
    from s group by 1
),
tipos as (
  select settlement_id, jsonb_agg(jsonb_build_object('nome', tipo, 'feitos', feitos, 'esperando', esperando) order by feitos desc, esperando desc, tipo) as lista
    from (select settlement_id, coalesce(tipo, 'Sem serviço') as tipo, count(*) filter (where status = 'completed') as feitos, count(*) filter (where status in ('pending', 'proximo')) as esperando
            from s group by 1, 2) t where feitos + esperando > 0 group by 1
),
entrega as (select settlement_id, count(*) as n from e group by 1),
gleba as (select settlement_id, jsonb_agg(name order by name) as nomes from public.glebas group by 1),
operador as (
  select o.settlement_id, jsonb_agg(p.name order by p.name) as nomes
    from public.operator_settlements o join public.profiles p on p.id = o.operator_id
   where exists (select 1 from public.user_roles r where r.user_id = o.operator_id and r.role = 'operator' and r.is_active) group by 1
)
select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.name, 'criado', l.created_at,
         'produtores', coalesce(g.produtores, 0), 'atendidos', coalesce(g.atendidos, 0), 'so_entrega', coalesce(g.so_entrega, 0),
         'feitos', coalesce(v.feitos, 0), 'patrulha', coalesce(v.patrulha, 0), 'execucao', coalesce(v.execucao, 0), 'esperando', coalesce(v.esperando, 0),
         'desde', v.desde, 'ultimo', v.ultimo, 'entregas', coalesce(n.n, 0),
         'tipos', coalesce(t.lista, '[]'::jsonb), 'glebas', coalesce(b.nomes, '[]'::jsonb), 'operadores', coalesce(o.nomes, '[]'::jsonb),
         -- O banco já recusa excluir um lugar em uso; aqui a tela fica sabendo antes.
         'em_uso', g.produtores is not null or exists (select 1 from public.services x where x.settlement_id = l.id)
                   or exists (select 1 from public.deliveries x where x.settlement_id = l.id) or exists (select 1 from public.producer_properties x where x.settlement_id = l.id))
       order by l.name, l.id), '[]'::jsonb)
  from lugar l left join gente g on g.settlement_id = l.id left join servico v on v.settlement_id = l.id left join tipos t on t.settlement_id = l.id
  left join entrega n on n.settlement_id = l.id left join gleba b on b.settlement_id = l.id left join operador o on o.settlement_id = l.id
$$;
revoke all on function public.assentamentos_resumo(text) from public, anon;
grant execute on function public.assentamentos_resumo(text) to authenticated, service_role;

-- Quem do lugar ainda não teve serviço: primeiro quem já pediu (o pedido mais antigo na frente), depois por nome.
create or replace function public.assentamento_faltam(_lugar uuid, _limite integer default 30, _pular integer default 0)
returns jsonb
language sql stable security invoker set search_path to 'public' as $$
with s as materialized (
  select x.producer_id, x.status, x.scheduled_date::date as pedido
    from public.services x left join public.demand_types d on d.id = x.demand_type_id
   where x.status <> 'cancelled' and d.category is distinct from 'entregas'
     and x.producer_id in (select id from public.producers where settlement_id = _lugar)
),
falta as materialized (
  select p.id, p.name, p.phone, p.gleba_id, (select min(s.pedido) from s where s.producer_id = p.id) as pedido,
         exists (select 1 from s where s.producer_id = p.id and s.status = 'in_progress') as execucao
    from public.producers p
   where p.settlement_id = _lugar and (select public.has_role(auth.uid(), 'admin'::app_role))
     and not exists (select 1 from s where s.producer_id = p.id and s.status = 'completed')
),
pagina as (select f.* from falta f order by f.pedido nulls last, f.name, f.id limit _limite offset greatest(_pular, 0))
select jsonb_build_object('total', (select count(*) from falta), 'pediram', (select count(*) from falta where pedido is not null),
  'lista', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'nome', f.name, 'telefone', nullif(f.phone, ''), 'gleba', g.name, 'pedido', f.pedido, 'execucao', f.execucao,
             'entrega', exists (select 1 from public.deliveries e where e.producer_id = f.id and e.status = 'completed')) order by f.pedido nulls last, f.name, f.id)
           from pagina f left join public.glebas g on g.id = f.gleba_id), '[]'::jsonb))
$$;
revoke all on function public.assentamento_faltam(uuid, integer, integer) from public, anon;
grant execute on function public.assentamento_faltam(uuid, integer, integer) to authenticated, service_role;
