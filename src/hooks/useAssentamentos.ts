import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { SERVICE_COLUMNS } from '@/hooks/useSupabaseData';
import { supabase } from '@/integrations/supabase/client';
import type { Lugar, QuemFalta } from '@/lib/assentamentos';
import { fetchAllRows } from '@/lib/fetchAll';

/** Começa com 'services': qualquer gravação de atendimento renova os números. */
const CHAVE = ['services', 'assentamentos'] as const;
export const PARTE = 30;

/** Os números de todos os lugares, já somados no banco. */
export const useLugares = () => useQuery({
  queryKey: [...CHAVE, 'resumo'],
  queryFn: async ({ signal }): Promise<Lugar[]> => {
    const { data, error } = await (supabase as any).rpc('assentamentos_resumo').abortSignal(signal);
    if (error) throw error;
    return data ?? [];
  },
});

export interface Faltam { total: number; pediram: number; lista: QuemFalta[] }
/** Quem do lugar ainda não teve serviço. Sem limite, vem a lista inteira (para o relatório). */
export async function buscarFaltam(lugar: string, limite: number | null, pular = 0, sinal?: AbortSignal): Promise<Faltam> {
  const q = (supabase as any).rpc('assentamento_faltam', { _lugar: lugar, _limite: limite, _pular: pular }), { data, error } = await (sinal ? q.abortSignal(sinal) : q);
  if (error) throw error;
  return data;
}
export const useFaltam = (lugar: string) => useInfiniteQuery({
  queryKey: [...CHAVE, 'faltam', lugar],
  initialPageParam: 0,
  queryFn: ({ pageParam, signal }) => buscarFaltam(lugar, PARTE, pageParam, signal),
  getNextPageParam: (ultima: Faltam, todas: Faltam[]) => { const n = todas.reduce((t, p) => t + p.lista.length, 0); return ultima.lista.length && n < ultima.total ? n : undefined; },
});

/** Os pedidos do lugar que ainda esperam, do mais antigo para o mais novo. */
export const esperandoNoLugar = (lugar: string) => fetchAllRows<any>(() => (supabase as any).from('services').select(SERVICE_COLUMNS)
  .eq('settlement_id', lugar).in('status', ['pending', 'proximo']).order('scheduled_date').order('id'));
