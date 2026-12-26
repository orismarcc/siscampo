-- REVERSÃO (não roda sozinha): remove só o que a migration 20261223000001 criou.
-- Antes: guarde as fotos do bucket urb-fotos se precisar delas.
drop policy if exists urb_fotos_enviar_arquivo on storage.objects;
drop policy if exists urb_fotos_ver_arquivo on storage.objects;
drop table if exists public.urb_ordens, public.urb_historico, public.urb_deteccoes, public.urb_ocorrencias,
  public.urb_fotos, public.urb_sessoes, public.urb_modelos, public.urb_categorias cascade;
drop sequence if exists public.urb_seq_ocorrencia, public.urb_seq_ordem;
drop function if exists public.urb_codigo_ocorrencia(), public.urb_calcular_prioridade(uuid, numeric, int, numeric),
  public.urb_consolidar_deteccao(uuid), public.urb_registrar_passagem(uuid), public.urb_marcar_manual(uuid, uuid, jsonb),
  public.urb_validar_ocorrencia(uuid, text, uuid, int, text), public.urb_abrir_ordem(uuid, text, text, text, text, date),
  public.urb_atualizar_ordem(uuid, text, text, text), public.urb_distancia_m(double precision, double precision, double precision, double precision),
  public.urb_equipe(), public.urb_captura();
-- depois, no painel do Supabase: apagar o bucket urb-fotos (vazio).
