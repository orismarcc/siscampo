-- Nomes que não se repetem: assentamento e serviço (na mesma secretaria) e gleba (no mesmo assentamento).
-- Se a internet cair na hora de cadastrar e a pessoa tentar de novo, o banco recusa o segundo.
-- Acento, maiúscula e espaço a mais não contam como diferença. Nada do que existe muda; se já houver nome repetido, esta mudança não entra.
create unique index if not exists settlements_nome_unico on public.settlements (secretaria_id, public.texto_busca(regexp_replace(btrim(name), '\s+', ' ', 'g')));
create unique index if not exists demand_types_nome_unico on public.demand_types (secretaria_id, public.texto_busca(regexp_replace(btrim(name), '\s+', ' ', 'g')));
create unique index if not exists glebas_nome_unico on public.glebas (settlement_id, public.texto_busca(regexp_replace(btrim(name), '\s+', ' ', 'g')));
