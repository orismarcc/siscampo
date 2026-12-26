import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { preparar, type DadosAnalises } from '@/lib/analises';

/** Finalizados e entregas do ano e do anterior, em uma consulta só. */
export function useAnalises(ano: number) {
  const consulta = useQuery({
    // Começa por 'services': qualquer gravação de atendimento já renova a tela.
    queryKey: ['services', 'analises', ano],
    queryFn: async ({ signal }) => {
      const { data, error } = await (supabase as any)
        .rpc('analises', { _ano: ano, _fuso: Intl.DateTimeFormat().resolvedOptions().timeZone }).abortSignal(signal);
      if (error) throw error;
      return data as DadosAnalises;
    },
    placeholderData: keepPreviousData,
  });
  const base = useMemo(() => (consulta.data ? preparar(consulta.data) : null), [consulta.data]);
  return { ...consulta, base };
}

/** Quantos produtores estão cadastrados no assentamento. */
export function useCadastradosNoLugar(id: string | undefined) {
  return useQuery({
    queryKey: ['producers', 'quantos', id],
    enabled: !!id,
    queryFn: async () => {
      const { count, error } = await supabase.from('producers').select('id', { count: 'exact', head: true }).eq('settlement_id', id!);
      if (error) throw error;
      return count ?? 0;
    },
  });
}
