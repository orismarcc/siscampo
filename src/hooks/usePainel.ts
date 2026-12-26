import { useEffect } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { buscarAtendimentos } from '@/hooks/useAtendimentosPagina';

export interface LugarEsperando { id: string | null; nome: string | null; total: number; maior: number | null; operadores: string[] }
export interface ResumoPainel {
  ano: number;
  anos: number[];
  /** Finalizados de janeiro a dezembro. */
  meses: number[];
  /** Assistência técnica com a data marcada já passada. */
  visitas: { total: number; mais_antiga: string | null };
  /** Pagaram e ainda esperam: o mesmo grupo da tela de Atendimentos. */
  espera: { total: number; maior: number | null; sem_quem_atenda: number };
  lugares: LugarEsperando[];
  campo: string[];
  manutencoes: { id: string; maquina: string | null; descricao: string | null; desde: string | null }[];
}

export function usePainel(ano: number) {
  return useQuery({
    // Começa por 'services': qualquer gravação de atendimento já renova o Painel.
    queryKey: ['services', 'painel', ano],
    queryFn: async ({ signal }) => {
      const { data, error } = await (supabase as any)
        .rpc('painel_resumo', { _ano: ano, _fuso: Intl.DateTimeFormat().resolvedOptions().timeZone }).abortSignal(signal);
      if (error) throw error;
      return data as ResumoPainel;
    },
    placeholderData: keepPreviousData,
  });
}

/** Os atendimentos em execução e na fila (só eles, pelos ids). */
export function useCampo(ids: string[] | undefined) {
  return useQuery({
    queryKey: ['services', 'painel-campo', ids],
    queryFn: async ({ signal }) => (ids?.length ? (await buscarAtendimentos(ids, signal)).servicos : []),
    enabled: !!ids,
    placeholderData: keepPreviousData,
  });
}

/** Renova o Painel quando alguém mexe em um atendimento. Várias mudanças seguidas viram uma consulta só. */
export function usePainelAoVivo() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const canal = supabase
      .channel('painel_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => {
        clearTimeout(espera);
        espera = setTimeout(() => queryClient.invalidateQueries({ queryKey: ['services'] }), 800);
      })
      .subscribe();
    return () => { clearTimeout(espera); supabase.removeChannel(canal); };
  }, [queryClient]);
}
