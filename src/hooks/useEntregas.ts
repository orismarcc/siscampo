import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import type { TermoEntrega } from '@/hooks/useSupabaseData';
import { friendlyDbError } from '@/lib/dbErrors';
import type { DentroDoLote, EntregaParaSalvar, FiltrosEntregas, ListaEntregas, PainelEntregas } from '@/lib/entregas';

/** Tudo começa com 'deliveries': qualquer gravação de entrega já renova a tela. */
const chave = (...x: unknown[]) => ['deliveries', 'tela', ...x];
async function chamar<T>(funcao: string, parametros: object, sinal?: AbortSignal): Promise<T> {
  const c = (supabase as any).rpc(funcao, parametros), { data, error } = await (sinal ? c.abortSignal(sinal) : c);
  if (error) throw error;
  return data as T;
}

/** Os lotes e as métricas. O ano só muda as métricas; os lotes vêm sempre inteiros. */
export const usePainelEntregas = (ano: number | null) => useQuery({
  queryKey: chave('painel', ano), placeholderData: keepPreviousData,
  queryFn: ({ signal }) => chamar<PainelEntregas>('entregas_painel', { _ano: ano }, signal),
});
export const useDentroDoLote = (lote: string) => useQuery({ queryKey: chave('lote', lote), queryFn: ({ signal }) => chamar<DentroDoLote>('entregas_do_lote', { _lote: lote }, signal) });

export const listarEntregas = (f: FiltrosEntregas, limite: number | null, sinal?: AbortSignal) => chamar<ListaEntregas>('entregas_lista', { _filtros: f, _limite: limite }, sinal);
export const useListaEntregas = (f: FiltrosEntregas, limite: number | null, ligado = true) => useQuery({
  queryKey: chave('lista', f, limite), enabled: ligado, placeholderData: keepPreviousData, queryFn: ({ signal }) => listarEntregas(f, limite, signal),
});

export interface EntregaAberta {
  id: string; producer_id: string; demand_type_id: string; settlement_id: string | null; quantity: number; notes: string | null; delivery_date_start: string | null; delivery_date_end: string | null; status: string; completed_at: string | null; created_at: string;
  producers: { name: string; phone: string | null; settlements: { name: string } | null } | null; demand_types: { name: string; foto_path: string | null } | null; settlements: { name: string } | null; creator: { name: string } | null;
  delivery_items: { lot_id: string; quantity: number; delivery_lots: { name: string; unit: string; usa_termo_padrao: boolean; termo_objeto: string | null } | null }[];
}
/** Uma entrega completa, com os termos anexados. */
export const useEntrega = (id: string | null) => useQuery({
  queryKey: chave('uma', id), enabled: !!id,
  queryFn: async ({ signal }): Promise<{ entrega: EntregaAberta; termos: TermoEntrega[] } | null> => {
    const [e, t] = await Promise.all([
      (supabase as any).from('deliveries').select(`id, producer_id, demand_type_id, settlement_id, quantity, notes, delivery_date_start, delivery_date_end, status, completed_at, created_at,
        producers:producer_id(name, phone, settlements(name)), demand_types(name, foto_path), settlements(name), creator:profiles!deliveries_created_by_fkey(name),
        delivery_items(lot_id, quantity, delivery_lots(name, unit, usa_termo_padrao, termo_objeto))`).eq('id', id).abortSignal(signal).maybeSingle(),
      (supabase as any).from('delivery_documents').select('id, delivery_id, file_path, file_name, mime_type, size_bytes, created_at').eq('delivery_id', id).order('created_at').order('id').abortSignal(signal),
    ]);
    if (e.error) throw e.error;
    if (t.error) throw t.error;
    return e.data ? { entrega: e.data, termos: t.data ?? [] } : null;
  },
});

/** Renova o que mostra entrega, lote ou estoque. */
function useRenovar() {
  const qc = useQueryClient();
  return () => Promise.all(['deliveries', 'delivery_lots', 'delivery_items'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
}
/** Salva uma ou várias entregas de uma vez: se uma for recusada, nenhuma entra. */
export function useSalvarEntregas() {
  const renovar = useRenovar(), { toast } = useToast();
  return useMutation({
    mutationFn: (entregas: EntregaParaSalvar[]) => chamar<string[]>('salvar_entregas', { _entregas: entregas }),
    onSuccess: (ids, l) => { toast({ title: l[0].id ? 'Entrega atualizada' : ids.length === 1 ? 'Entrega cadastrada' : `${ids.length} entregas cadastradas` }); },
    onError: (e: Error) => { toast({ title: 'Não foi salvo', description: friendlyDbError(e), variant: 'destructive' }); },
    onSettled: () => renovar(),
  });
}
/** Marca como entregue só o que ainda falta entregar. */
export function useMarcarEntregue() {
  const renovar = useRenovar(), { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, dia }: { id: string; dia: string }) => {
      const { data, error } = await supabase.from('deliveries').update({ status: 'completed', completed_at: `${dia}T12:00:00.000Z` } as any).eq('id', id).eq('status', 'pending').select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Esta entrega já estava marcada ou não existe mais. A tela foi atualizada.');
    },
    onSuccess: () => { toast({ title: 'Marcada como entregue' }); },
    onError: (e: Error) => { toast({ title: 'Não foi marcada', description: friendlyDbError(e), variant: 'destructive' }); },
    onSettled: () => renovar(),
  });
}
