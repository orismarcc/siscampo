import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { buscarProdutores } from '@/hooks/useProdutoresPagina';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { friendlyDbError } from '@/lib/dbErrors';
import type { Filtros, Lista } from '@/lib/produtores';

/** Começa com 'services': a situação de cada um muda quando um atendimento muda. */
export const PRODUTORES = ['services', 'produtores'] as const;

/** Produtores do filtro com a situação de cada um. Sem limite = todos (mapa e exclusão em grupo). */
export function useProdutores(filtros: Filtros, limite: number | null, ligado = true) {
  return useQuery({
    queryKey: [...PRODUTORES, 'lista', filtros, limite], enabled: ligado, placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<Lista> => {
      const { data, error } = await (supabase as any).rpc('produtores_balcao', { _filtros: filtros, _limite: limite }).abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });
}

/** O cadastro completo de um produtor, com CPF e para onde distribui. */
export const useFichaDoProdutor = (id: string | null) => useQuery({
  queryKey: ['producers', 'ficha', id], enabled: !!id,
  queryFn: async ({ signal }) => {
    const [cadastro, vai] = await Promise.all([buscarProdutores([id!], signal), (supabase as any).from('producers').select('distribui, distribui_outro').eq('id', id).abortSignal(signal).maybeSingle()]);
    if (vai.error) throw vai.error;
    return cadastro[0] ? { ...cadastro[0], ...vai.data } : null;
  },
});

/** Exclui quem não tem histórico. Se tiver, o banco recusa e nada se perde. */
export function useExcluirProdutores() {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase.from('producers').delete().in('id', ids).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Nenhum cadastro foi excluído. Recarregue a página e tente de novo.');
      return data.length;
    },
    onSuccess: (n) => toast({ title: n === 1 ? 'Cadastro excluído' : `${n} cadastros excluídos` }),
    onError: (e: Error) => toast({ title: 'Não foi excluído', description: friendlyDbError(e), variant: 'destructive' }),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['producers'] }); return qc.invalidateQueries({ queryKey: PRODUTORES }); },
  });
}
