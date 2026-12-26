-- ============================================================================
-- Inteligência Urbana (zeladoria com celular no caminhão): tabelas urb_*.
-- Decisões do responsável (22/12/2026):
--   * módulo separado do Siscamp, mas no mesmo banco, SÓ com tabelas novas de
--     prefixo urb_ e um bucket próprio (urb-fotos). Nenhuma tabela, função ou
--     regra existente é alterada. Reversão: supabase/reversao/ (não roda sozinha).
--   * quem captura (celular no caminhão): admin, operador ou motorista;
--     quem valida e abre ordem: admin e operador; configuração: admin.
--   * a IA NUNCA cria ordem sozinha: só ocorrência "aguardando" validação.
--   * a classificação da IA e a humana ficam separadas (categoria_ia_id x categoria_id).
--   * a foto original é apagada após o processamento (só fica a borrada).
--   * localização ausente = "pendente", nunca inventada.
--   * o processador (Python, no computador do responsável) usa a chave de
--     serviço e chama as funções marcadas "só service_role".
-- ============================================================================

-- ── Quem pode o quê ─────────────────────────────────────────────────────────
create or replace function public.urb_equipe()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin'::app_role) or public.has_role(auth.uid(), 'operator'::app_role)
$$;

create or replace function public.urb_captura()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.urb_equipe() or public.has_role(auth.uid(), 'motorista'::app_role)
$$;

revoke execute on function public.urb_equipe() from public, anon;
revoke execute on function public.urb_captura() from public, anon;
grant execute on function public.urb_equipe() to authenticated;
grant execute on function public.urb_captura() to authenticated;

-- Distância em metros entre dois pontos (sem PostGIS).
create or replace function public.urb_distancia_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable
as $$
  select 6371000 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- ── Cadastros ───────────────────────────────────────────────────────────────
create table public.urb_categorias (
  id                 uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  codigo             text not null,
  nome               text not null,
  descricao          text,
  grupo              text not null check (grupo in ('vias', 'limpeza', 'infraestrutura')),
  prioridade_padrao  int  not null default 50 check (prioridade_padrao between 0 and 100),
  ativa              boolean not null default true,
  detectavel_por_ia  boolean not null default false,  -- só vira true quando um modelo treinado cobre a classe
  confianca_minima   numeric not null default 0.40 check (confianca_minima between 0 and 1),
  confianca_alta     numeric not null default 0.80 check (confianca_alta between 0 and 1),
  criada_em          timestamptz not null default now(),
  check (confianca_alta >= confianca_minima),
  unique (secretaria_id, codigo)
);

create table public.urb_modelos (
  id          uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  nome        text not null,
  versao      text not null,
  licenca     text not null,
  arquivo     text,
  ativo       boolean not null default false,
  metricas    jsonb not null default '{}'::jsonb,
  criado_em   timestamptz not null default now(),
  unique (secretaria_id, nome, versao)
);

insert into public.urb_categorias (codigo, nome, descricao, grupo, prioridade_padrao, detectavel_por_ia) values
  ('buraco',            'Buraco no asfalto',        'Cavidade no pavimento', 'vias', 80, true),
  ('afundamento',       'Afundamento de asfalto',   'Pavimento rebaixado', 'vias', 65, false),
  ('asfalto_esfarelando','Asfalto esfarelando',     'Pavimento desagregando', 'vias', 55, false),
  ('trinca',            'Trinca ou rachadura',      'Fissuras no pavimento', 'vias', 40, false),
  ('bueiro_afundado',   'Tampa de bueiro afundada', 'Tampa danificada, ausente ou afundada', 'vias', 70, false),
  ('faixa_apagada',     'Faixa de pedestre apagada','Sinalização horizontal desgastada', 'infraestrutura', 45, false),
  ('entulho',           'Entulho',                  'Entulho e descarte de obra', 'limpeza', 50, false),
  ('lixo_irregular',    'Lixo e descarte irregular','Acúmulo de resíduos fora de coleta', 'limpeza', 55, false),
  ('mato_alto',         'Mato alto',                'Vegetação obstruindo via ou calçada', 'infraestrutura', 45, false),
  ('placa_danificada',  'Placa danificada',         'Sinalização vertical danificada ou pichada', 'infraestrutura', 40, false);

-- ── Captura ─────────────────────────────────────────────────────────────────
create table public.urb_sessoes (
  id           uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  criada_por   uuid not null references auth.users (id),
  veiculo      text not null,
  status       text not null default 'aberta' check (status in ('aberta', 'encerrada')),
  iniciada_em  timestamptz not null default now(),
  encerrada_em timestamptz,
  observacao   text
);
create index urb_sessoes_criada_por_idx on public.urb_sessoes (criada_por, iniciada_em desc);

create table public.urb_fotos (
  id             uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  sessao_id      uuid not null references public.urb_sessoes (id),
  checksum       text not null,                       -- evita duplicar no reenvio (fila offline)
  capturada_em   timestamptz not null,                -- horário REAL da foto, não o do envio
  lat            double precision check (lat between -90 and 90),
  lng            double precision check (lng between -180 and 180),
  precisao_m     double precision,
  rumo_graus     double precision,
  velocidade_ms  double precision,
  caminho_original text,                              -- apagado após o processamento
  caminho_final    text,                              -- foto já borrada
  status         text not null default 'recebida' check (status in ('recebida', 'processando', 'processada', 'erro')),
  tentativas     int not null default 0,
  erro           text,
  modelo_id      uuid references public.urb_modelos (id),
  processada_em  timestamptz,
  criada_em      timestamptz not null default now(),
  unique (sessao_id, checksum),
  check ((lat is null) = (lng is null))
);
create index urb_fotos_fila_idx on public.urb_fotos (status, criada_em) where status in ('recebida', 'erro');
create index urb_fotos_geo_idx  on public.urb_fotos (lat, lng) where lat is not null;

-- ── Ocorrências e detecções ─────────────────────────────────────────────────
create sequence public.urb_seq_ocorrencia;
create sequence public.urb_seq_ordem;

create table public.urb_ocorrencias (
  id                   uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  codigo               text not null,
  categoria_ia_id      uuid not null references public.urb_categorias (id),  -- o que a IA (ou a marcação manual) disse
  categoria_id         uuid not null references public.urb_categorias (id),  -- o que vale (humano pode corrigir)
  lat                  double precision,
  lng                  double precision,
  localizacao_pendente boolean not null default false,
  endereco             text,
  veiculo              text,
  primeira_foto_id     uuid references public.urb_fotos (id),
  ultima_foto_id       uuid references public.urb_fotos (id),
  deteccoes            int not null default 1,
  confianca_max        numeric,
  faixa_confianca      text not null default 'media' check (faixa_confianca in ('alta', 'media')),
  prioridade           int not null default 50 check (prioridade between 0 and 100),
  prioridade_motivo    text,
  status_validacao     text not null default 'aguardando'
                         check (status_validacao in ('aguardando', 'confirmada', 'rejeitada', 'duplicada', 'nova_vistoria')),
  status_operacional   text not null default 'detectada'
                         check (status_operacional in ('detectada', 'ordem_aberta', 'em_execucao', 'aguardando_conferencia', 'resolvida')),
  motivo_rejeicao      text,
  validada_por         uuid references auth.users (id),
  validada_em          timestamptz,
  reincidencia_de      uuid references public.urb_ocorrencias (id),
  vista_primeira_em    timestamptz not null default now(),
  vista_ultima_em      timestamptz not null default now(),
  passagem_limpa_em    timestamptz,                   -- passagem seguinte sem o problema (sugere reparo; humano confirma)
  passagem_limpa_foto_id uuid references public.urb_fotos (id),
  criada_em            timestamptz not null default now(),
  check (localizacao_pendente = (lat is null)),
  check ((lat is null) = (lng is null)),
  check (status_validacao <> 'rejeitada' or motivo_rejeicao is not null),
  unique (secretaria_id, codigo)
);
create index urb_ocorrencias_geo_idx    on public.urb_ocorrencias (categoria_ia_id, lat, lng) where lat is not null;
create index urb_ocorrencias_status_idx on public.urb_ocorrencias (status_validacao, status_operacional);

create table public.urb_deteccoes (
  id             uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  foto_id        uuid not null references public.urb_fotos (id),
  categoria_id   uuid not null references public.urb_categorias (id),
  modelo_id      uuid references public.urb_modelos (id),
  origem         text not null default 'ia' check (origem in ('ia', 'manual')),
  confianca      numeric not null check (confianca between 0 and 1),
  caixa          jsonb,                                -- {x,y,w,h} de 0 a 1 sobre a foto borrada
  caminho_recorte text,
  ocorrencia_id  uuid references public.urb_ocorrencias (id),
  criada_por     uuid references auth.users (id),
  criada_em      timestamptz not null default now()
);
create index urb_deteccoes_foto_idx on public.urb_deteccoes (foto_id);
create index urb_deteccoes_ocorrencia_idx on public.urb_deteccoes (ocorrencia_id);

create table public.urb_historico (
  id            uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  ocorrencia_id uuid not null references public.urb_ocorrencias (id),
  evento        text not null,
  detalhe       jsonb not null default '{}'::jsonb,
  usuario_id    uuid references auth.users (id),       -- vazio = o próprio sistema
  criado_em     timestamptz not null default now()
);
create index urb_historico_ocorrencia_idx on public.urb_historico (ocorrencia_id, criado_em);

create table public.urb_ordens (
  id              uuid primary key default gen_random_uuid(),
  secretaria_id uuid not null default public.minha_secretaria() references public.secretarias (id) on delete restrict,
  numero          text not null,
  ocorrencia_id   uuid not null references public.urb_ocorrencias (id),
  tipo_servico    text not null,
  descricao       text,
  prioridade      int not null check (prioridade between 0 and 100),
  responsavel     text,
  equipe          text,
  prazo           date,
  status          text not null default 'atribuida'
                    check (status in ('atribuida', 'em_execucao', 'aguardando_conferencia', 'resolvida', 'cancelada')),
  foto_execucao_path text,
  aberta_por      uuid not null references auth.users (id),
  aberta_em       timestamptz not null default now(),
  executada_por   uuid references auth.users (id),
  conferida_por   uuid references auth.users (id),
  concluida_em    timestamptz,
  unique (secretaria_id, numero)
);
create index urb_ordens_ocorrencia_idx on public.urb_ordens (ocorrencia_id);
-- no máximo uma ordem ativa por ocorrência
create unique index urb_ordens_ativa_uniq on public.urb_ordens (ocorrencia_id) where status not in ('resolvida', 'cancelada');

-- Código legível da ocorrência.
create or replace function public.urb_codigo_ocorrencia()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.codigo is null or new.codigo = '' then
    new.codigo := 'OC-' || to_char(now() at time zone 'America/Cuiaba', 'YYYYMMDD') || '-' || lpad(nextval('public.urb_seq_ocorrencia')::text, 4, '0');
  end if;
  return new;
end $$;
create trigger urb_ocorrencias_codigo before insert on public.urb_ocorrencias
  for each row execute function public.urb_codigo_ocorrencia();

-- ── Prioridade de 0 a 100, com o motivo escrito ─────────────────────────────
create or replace function public.urb_calcular_prioridade(_categoria uuid, _confianca numeric, _deteccoes int, _area numeric)
returns table (nota int, motivo text)
language plpgsql stable set search_path = public
as $$
declare
  c public.urb_categorias;
  base numeric; conf numeric; rec numeric; tam numeric; total numeric;
begin
  select * into c from public.urb_categorias where id = _categoria;
  base := c.prioridade_padrao * 0.5;
  conf := coalesce(_confianca, 0) * 20;
  rec  := least(coalesce(_deteccoes, 1), 10) * 2;
  tam  := least(coalesce(_area, 0) * 100, 10);
  total := greatest(0, least(100, round(base + conf + rec + tam)));
  nota := total::int;
  motivo := format('Tipo "%s" (peso %s de 50); confiança %s%% (até 20); visto em %s foto(s) (até 20); tamanho na imagem %s%% (até 10).',
                   c.nome, round(base), round(coalesce(_confianca, 0) * 100), coalesce(_deteccoes, 1), round(coalesce(_area, 0) * 100));
  return next;
end $$;

-- ── Processador: junta a detecção a uma ocorrência (só service_role) ────────
create or replace function public.urb_consolidar_deteccao(_deteccao uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  d public.urb_deteccoes; f public.urb_fotos; cat public.urb_categorias; s public.urb_sessoes;
  oc public.urb_ocorrencias; resolvida public.urb_ocorrencias;
  area numeric; p record; nova uuid; conf_max numeric;
begin
  select * into d from public.urb_deteccoes where id = _deteccao;
  if not found then raise exception 'detecção inexistente' using errcode = 'P0002'; end if;
  if d.ocorrencia_id is not null then return d.ocorrencia_id; end if;      -- idempotente
  select * into f from public.urb_fotos where id = d.foto_id;
  select * into cat from public.urb_categorias where id = d.categoria_id;
  select * into s from public.urb_sessoes where id = f.sessao_id;

  -- confiança abaixo do mínimo: guarda a detecção para análise, sem criar ocorrência
  if d.origem = 'ia' and d.confianca < cat.confianca_minima then return null; end if;

  area := coalesce((d.caixa->>'w')::numeric * (d.caixa->>'h')::numeric, 0);

  if f.lat is not null then
    -- mesma categoria, a menos de ~15 m, ainda não resolvida (inclui rejeitadas: falso positivo recorrente não reabre)
    select * into oc from public.urb_ocorrencias o
     where o.categoria_ia_id = d.categoria_id and o.lat is not null
       and o.secretaria_id = f.secretaria_id
       and o.status_operacional <> 'resolvida' and o.status_validacao <> 'duplicada'
       and o.lat between f.lat - 0.0003 and f.lat + 0.0003
       and o.lng between f.lng - 0.0003 and f.lng + 0.0003
       and public.urb_distancia_m(o.lat, o.lng, f.lat, f.lng) <= 15
     order by public.urb_distancia_m(o.lat, o.lng, f.lat, f.lng)
     limit 1;
  end if;

  if found and oc.id is not null then
    conf_max := greatest(coalesce(oc.confianca_max, 0), d.confianca);
    select * into p from public.urb_calcular_prioridade(oc.categoria_id, conf_max, oc.deteccoes + 1, area);
    update public.urb_ocorrencias set
      deteccoes = deteccoes + 1,
      ultima_foto_id = f.id,
      vista_ultima_em = greatest(vista_ultima_em, f.capturada_em),
      confianca_max = conf_max,
      faixa_confianca = case when conf_max >= cat.confianca_alta then 'alta' else 'media' end,
      prioridade = p.nota, prioridade_motivo = p.motivo
     where id = oc.id;
    update public.urb_deteccoes set ocorrencia_id = oc.id where id = d.id;
    insert into public.urb_historico (secretaria_id, ocorrencia_id, evento, detalhe)
      values (oc.secretaria_id, oc.id, 'deteccao_agrupada', jsonb_build_object('foto_id', f.id, 'confianca', d.confianca, 'origem', d.origem));
    return oc.id;
  end if;

  -- reincidência: já houve ocorrência resolvida no mesmo ponto
  resolvida := null;
  if f.lat is not null then
    select * into resolvida from public.urb_ocorrencias o
     where o.categoria_ia_id = d.categoria_id and o.lat is not null and o.status_operacional = 'resolvida'
       and o.secretaria_id = f.secretaria_id
       and o.lat between f.lat - 0.0003 and f.lat + 0.0003
       and o.lng between f.lng - 0.0003 and f.lng + 0.0003
       and public.urb_distancia_m(o.lat, o.lng, f.lat, f.lng) <= 15
     order by o.vista_ultima_em desc limit 1;
  end if;

  select * into p from public.urb_calcular_prioridade(d.categoria_id, d.confianca, 1, area);
  insert into public.urb_ocorrencias
    (secretaria_id, codigo, categoria_ia_id, categoria_id, lat, lng, localizacao_pendente, veiculo, primeira_foto_id, ultima_foto_id,
     confianca_max, faixa_confianca, prioridade, prioridade_motivo, reincidencia_de, vista_primeira_em, vista_ultima_em)
  values
    (f.secretaria_id, '', d.categoria_id, d.categoria_id, f.lat, f.lng, f.lat is null, s.veiculo, f.id, f.id,
     d.confianca, case when d.confianca >= cat.confianca_alta then 'alta' else 'media' end, p.nota, p.motivo,
     case when resolvida.id is not null then resolvida.id end, f.capturada_em, f.capturada_em)
  returning id into nova;
  update public.urb_deteccoes set ocorrencia_id = nova where id = d.id;
  insert into public.urb_historico (secretaria_id, ocorrencia_id, evento, detalhe)
    values (f.secretaria_id, nova, 'detectada', jsonb_build_object('foto_id', f.id, 'confianca', d.confianca, 'origem', d.origem,
            'reincidencia', resolvida.id is not null));
  return nova;
end $$;
revoke execute on function public.urb_consolidar_deteccao(uuid) from public, anon, authenticated;
grant execute on function public.urb_consolidar_deteccao(uuid) to service_role;

-- ── Processador: a rua foi fotografada de novo e o problema não apareceu ────
-- Só SUGERE o reparo (antes/depois); quem confirma é a equipe.
create or replace function public.urb_registrar_passagem(_foto uuid)
returns int
language plpgsql security definer set search_path = public
as $$
declare f public.urb_fotos; o record; n int := 0;
begin
  select * into f from public.urb_fotos where id = _foto;
  if not found or f.lat is null then return 0; end if;
  for o in
    select oc.* from public.urb_ocorrencias oc
     where oc.secretaria_id = f.secretaria_id and oc.lat is not null and oc.status_operacional <> 'resolvida' and oc.status_validacao = 'confirmada'
       and f.capturada_em > oc.vista_ultima_em + interval '1 hour'
       and oc.lat between f.lat - 0.0002 and f.lat + 0.0002
       and oc.lng between f.lng - 0.0002 and f.lng + 0.0002
       and public.urb_distancia_m(oc.lat, oc.lng, f.lat, f.lng) <= 10
       and not exists (select 1 from public.urb_deteccoes d where d.foto_id = f.id and d.categoria_id = oc.categoria_ia_id)
  loop
    update public.urb_ocorrencias set passagem_limpa_em = f.capturada_em, passagem_limpa_foto_id = f.id where id = o.id;
    insert into public.urb_historico (secretaria_id, ocorrencia_id, evento, detalhe)
      values (o.secretaria_id, o.id, 'passagem_sem_problema', jsonb_build_object('foto_id', f.id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.urb_registrar_passagem(uuid) from public, anon, authenticated;
grant execute on function public.urb_registrar_passagem(uuid) to service_role;

-- ── Equipe: marcar à mão (enquanto a IA não cobre a classe) ─────────────────
create or replace function public.urb_marcar_manual(_foto uuid, _categoria uuid, _caixa jsonb default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare det uuid; sec uuid;
begin
  if not public.urb_equipe() then raise exception 'sem permissão' using errcode = '42501'; end if;
  select secretaria_id into sec from public.urb_fotos where id = _foto;
  if sec is null then raise exception 'foto inexistente' using errcode = 'P0002'; end if;
  if sec <> public.minha_secretaria() then raise exception 'sem permissão' using errcode = '42501'; end if;
  insert into public.urb_deteccoes (secretaria_id, foto_id, categoria_id, origem, confianca, caixa, criada_por)
    values (sec, _foto, _categoria, 'manual', 1, _caixa, auth.uid()) returning id into det;
  return public.urb_consolidar_deteccao(det);
end $$;
revoke execute on function public.urb_marcar_manual(uuid, uuid, jsonb) from public, anon;
grant execute on function public.urb_marcar_manual(uuid, uuid, jsonb) to authenticated;

-- ── Equipe: validar a ocorrência ────────────────────────────────────────────
create or replace function public.urb_validar_ocorrencia(
  _ocorrencia uuid, _decisao text, _categoria uuid default null, _prioridade int default null, _motivo text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare o public.urb_ocorrencias; novo text;
begin
  if not public.urb_equipe() then raise exception 'sem permissão' using errcode = '42501'; end if;
  select * into o from public.urb_ocorrencias where id = _ocorrencia for update;
  if not found then raise exception 'ocorrência inexistente' using errcode = 'P0002'; end if;
  if o.secretaria_id <> public.minha_secretaria() then raise exception 'sem permissão' using errcode = '42501'; end if;
  novo := case _decisao when 'confirmar' then 'confirmada' when 'rejeitar' then 'rejeitada'
                        when 'duplicada' then 'duplicada' when 'nova_vistoria' then 'nova_vistoria' end;
  if novo is null then raise exception 'decisão inválida' using errcode = '22023'; end if;
  if novo in ('rejeitada', 'duplicada') and (_motivo is null or btrim(_motivo) = '') then
    raise exception 'informe o motivo' using errcode = '23514';
  end if;
  if o.status_operacional <> 'detectada' then
    raise exception 'ocorrência já está em atendimento' using errcode = '23514';
  end if;
  update public.urb_ocorrencias set
    status_validacao = novo,
    motivo_rejeicao = case when novo in ('rejeitada', 'duplicada') then btrim(_motivo) else null end,
    categoria_id = coalesce(_categoria, categoria_id),
    prioridade = coalesce(_prioridade, prioridade),
    validada_por = auth.uid(), validada_em = now()
   where id = _ocorrencia;
  insert into public.urb_historico (secretaria_id, ocorrencia_id, evento, detalhe, usuario_id)
    values (o.secretaria_id, _ocorrencia, 'validacao', jsonb_build_object('decisao', novo, 'motivo', _motivo,
            'categoria_ia', o.categoria_ia_id, 'categoria_humana', coalesce(_categoria, o.categoria_id),
            'prioridade_antes', o.prioridade, 'prioridade_depois', coalesce(_prioridade, o.prioridade)), auth.uid());
end $$;
revoke execute on function public.urb_validar_ocorrencia(uuid, text, uuid, int, text) from public, anon;
grant execute on function public.urb_validar_ocorrencia(uuid, text, uuid, int, text) to authenticated;

-- ── Equipe: ordem de serviço (só de ocorrência confirmada) ──────────────────
create or replace function public.urb_abrir_ordem(
  _ocorrencia uuid, _tipo_servico text, _descricao text default null,
  _responsavel text default null, _equipe text default null, _prazo date default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare o public.urb_ocorrencias; nova uuid;
begin
  if not public.urb_equipe() then raise exception 'sem permissão' using errcode = '42501'; end if;
  select * into o from public.urb_ocorrencias where id = _ocorrencia for update;
  if not found then raise exception 'ocorrência inexistente' using errcode = 'P0002'; end if;
  if o.secretaria_id <> public.minha_secretaria() then raise exception 'sem permissão' using errcode = '42501'; end if;
  if o.status_validacao <> 'confirmada' then
    raise exception 'só ocorrência confirmada gera ordem' using errcode = '23514';
  end if;
  if _tipo_servico is null or btrim(_tipo_servico) = '' then
    raise exception 'informe o tipo de serviço' using errcode = '23514';
  end if;
  insert into public.urb_ordens (secretaria_id, numero, ocorrencia_id, tipo_servico, descricao, prioridade, responsavel, equipe, prazo, aberta_por)
    values (o.secretaria_id, 'OS-U-' || to_char(now() at time zone 'America/Cuiaba', 'YYYY') || '-' || lpad(nextval('public.urb_seq_ordem')::text, 4, '0'),
            _ocorrencia, btrim(_tipo_servico), _descricao, o.prioridade, _responsavel, _equipe, _prazo, auth.uid())
    returning id into nova;
  update public.urb_ocorrencias set status_operacional = 'ordem_aberta' where id = _ocorrencia;
  insert into public.urb_historico (secretaria_id, ocorrencia_id, evento, detalhe, usuario_id)
    values (o.secretaria_id, _ocorrencia, 'ordem_aberta', jsonb_build_object('ordem_id', nova, 'prazo', _prazo, 'responsavel', _responsavel), auth.uid());
  return nova;
end $$;
revoke execute on function public.urb_abrir_ordem(uuid, text, text, text, text, date) from public, anon;
grant execute on function public.urb_abrir_ordem(uuid, text, text, text, text, date) to authenticated;

create or replace function public.urb_atualizar_ordem(_ordem uuid, _status text, _observacao text default null, _foto_execucao text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare r public.urb_ordens; oper text;
begin
  if not public.urb_equipe() then raise exception 'sem permissão' using errcode = '42501'; end if;
  select * into r from public.urb_ordens where id = _ordem for update;
  if not found then raise exception 'ordem inexistente' using errcode = 'P0002'; end if;
  if r.secretaria_id <> public.minha_secretaria() then raise exception 'sem permissão' using errcode = '42501'; end if;
  if not (
       (r.status = 'atribuida'              and _status in ('em_execucao', 'cancelada'))
    or (r.status = 'em_execucao'            and _status in ('aguardando_conferencia', 'cancelada'))
    or (r.status = 'aguardando_conferencia' and _status in ('resolvida', 'em_execucao'))
  ) then
    raise exception 'mudança de situação não permitida (% para %)', r.status, _status using errcode = '23514';
  end if;
  update public.urb_ordens set
    status = _status,
    foto_execucao_path = coalesce(_foto_execucao, foto_execucao_path),
    executada_por = case when _status = 'aguardando_conferencia' then auth.uid() else executada_por end,
    conferida_por = case when _status = 'resolvida' then auth.uid() else conferida_por end,
    concluida_em  = case when _status = 'resolvida' then now() else concluida_em end
   where id = _ordem;
  oper := case _status when 'em_execucao' then 'em_execucao' when 'aguardando_conferencia' then 'aguardando_conferencia'
                       when 'resolvida' then 'resolvida' else 'detectada' end;
  update public.urb_ocorrencias set status_operacional = oper where id = r.ocorrencia_id;
  insert into public.urb_historico (secretaria_id, ocorrencia_id, evento, detalhe, usuario_id)
    values (r.secretaria_id, r.ocorrencia_id, 'ordem_' || _status, jsonb_build_object('ordem_id', _ordem, 'observacao', _observacao), auth.uid());
end $$;
revoke execute on function public.urb_atualizar_ordem(uuid, text, text, text) from public, anon;
grant execute on function public.urb_atualizar_ordem(uuid, text, text, text) to authenticated;

-- ── Segurança por linha ─────────────────────────────────────────────────────
alter table public.urb_categorias  enable row level security;
alter table public.urb_modelos     enable row level security;
alter table public.urb_sessoes     enable row level security;
alter table public.urb_fotos       enable row level security;
alter table public.urb_ocorrencias enable row level security;
alter table public.urb_deteccoes   enable row level security;
alter table public.urb_historico   enable row level security;
alter table public.urb_ordens      enable row level security;

revoke all on public.urb_categorias, public.urb_modelos, public.urb_sessoes, public.urb_fotos,
              public.urb_ocorrencias, public.urb_deteccoes, public.urb_historico, public.urb_ordens from public, anon;
grant select on public.urb_categorias, public.urb_modelos, public.urb_ocorrencias, public.urb_deteccoes,
                public.urb_historico, public.urb_ordens to authenticated;
grant select, insert, update on public.urb_sessoes to authenticated;
grant select, insert on public.urb_fotos to authenticated;
grant insert, update on public.urb_categorias, public.urb_modelos to authenticated;

create policy urb_categorias_ler on public.urb_categorias for select to authenticated using (public.urb_equipe());
create policy urb_categorias_admin on public.urb_categorias for all to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role)) with check (public.has_role(auth.uid(), 'admin'::app_role));
create policy urb_modelos_ler on public.urb_modelos for select to authenticated using (public.urb_equipe());
create policy urb_modelos_admin on public.urb_modelos for all to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role)) with check (public.has_role(auth.uid(), 'admin'::app_role));

create policy urb_sessoes_ver on public.urb_sessoes for select to authenticated
  using (criada_por = auth.uid() or public.urb_equipe());
create policy urb_sessoes_criar on public.urb_sessoes for insert to authenticated
  with check (criada_por = auth.uid() and public.urb_captura());
create policy urb_sessoes_encerrar on public.urb_sessoes for update to authenticated
  using (criada_por = auth.uid() and public.urb_captura()) with check (criada_por = auth.uid());

create policy urb_fotos_ver on public.urb_fotos for select to authenticated
  using (public.urb_equipe() or exists (select 1 from public.urb_sessoes s where s.id = sessao_id and s.criada_por = auth.uid()));
create policy urb_fotos_enviar on public.urb_fotos for insert to authenticated
  with check (public.urb_captura() and status = 'recebida'
              and exists (select 1 from public.urb_sessoes s where s.id = sessao_id and s.criada_por = auth.uid()));

create policy urb_ocorrencias_ver on public.urb_ocorrencias for select to authenticated using (public.urb_equipe());
create policy urb_deteccoes_ver   on public.urb_deteccoes   for select to authenticated using (public.urb_equipe());
create policy urb_historico_ver   on public.urb_historico   for select to authenticated using (public.urb_equipe());
create policy urb_ordens_ver      on public.urb_ordens       for select to authenticated using (public.urb_equipe());


-- ── Isolamento por secretaria (mesmo padrão de todas as tabelas do sistema) ──
do $$
declare t text;
begin
  foreach t in array array['urb_categorias', 'urb_modelos', 'urb_sessoes', 'urb_fotos', 'urb_ocorrencias',
                           'urb_deteccoes', 'urb_historico', 'urb_ordens']
  loop
    execute format('create index %I on public.%I (secretaria_id)', 'idx_' || t || '_secretaria', t);
    execute format(
      'create policy isolamento_secretaria_select on public.%I as restrictive
         for select to authenticated
         using (secretaria_id in (select unnest(public.secretarias_visiveis())))', t);
    execute format(
      'create policy isolamento_secretaria_insert on public.%I as restrictive
         for insert to authenticated
         with check (secretaria_id = (select public.minha_secretaria()))', t);
    execute format(
      'create policy isolamento_secretaria_update on public.%I as restrictive
         for update to authenticated
         using (secretaria_id = (select public.minha_secretaria()))
         with check (secretaria_id = (select public.minha_secretaria()))', t);
    execute format(
      'create policy isolamento_secretaria_delete on public.%I as restrictive
         for delete to authenticated
         using (secretaria_id = (select public.minha_secretaria()))', t);
  end loop;
end $$;

-- ── Arquivos: bucket privado ────────────────────────────────────────────────
-- Estrutura: <id da sessão>/original/<foto>.jpg (some após processar) e <id da sessão>/final/<foto>.jpg (borrada).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('urb-fotos', 'urb-fotos', false, 4194304, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Quem captura envia só para as próprias sessões (a pasta começa pelo id da sessão).
create policy urb_fotos_enviar_arquivo on storage.objects for insert to authenticated
  with check (bucket_id = 'urb-fotos' and public.urb_captura()
              and (storage.foldername(name))[2] = 'original'
              and exists (select 1 from public.urb_sessoes s
                           where s.id::text = (storage.foldername(name))[1] and s.criada_por = auth.uid()));
-- A equipe vê só as fotos já borradas.
create policy urb_fotos_ver_arquivo on storage.objects for select to authenticated
  using (bucket_id = 'urb-fotos' and public.urb_equipe() and (storage.foldername(name))[2] = 'final');
