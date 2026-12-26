import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { applyPropertyOverlay, SERVICE_COLUMNS } from '@/hooks/useSupabaseData';
import { supabase } from '@/integrations/supabase/client';
import type { Indicador, Resumo } from '@/lib/colaboradores';
import { friendlyDbError } from '@/lib/dbErrors';
import { fetchAllRows } from '@/lib/fetchAll';

/** Feitos, em execução, esperando e horas de cada pessoa, já contados no banco. */
export const useResumoColaboradores = () => useQuery({
  queryKey: ['services', 'colaboradores'], // qualquer gravação de atendimento renova os números
  queryFn: async ({ signal }): Promise<Resumo> => {
    const { data, error } = await (supabase as any).rpc('colaboradores_resumo').abortSignal(signal);
    if (error) throw error;
    return data;
  },
});

export const useIndicadores = () => useQuery({
  queryKey: ['indicadores'],
  queryFn: () => fetchAllRows<Indicador>(() => (supabase as any).from('indicadores').select('id, nome, funcao, cargo, partido, telefone, email, nascimento, naturalidade, biografia, link, foto_url, is_active').order('nome').order('id')),
});

export function useSalvarIndicador() {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...dados }: Partial<Indicador>) => {
      const t = (supabase as any).from('indicadores'), { error } = id ? await t.update(dados).eq('id', id).select('id').single() : await t.insert(dados).select('id').single();
      if (error) throw error.code === '23505' ? new Error('Já existe alguém com esse nome.') : error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['indicadores'] }); toast({ title: 'Dados salvos' }); },
    onError: (e: Error) => toast({ title: 'Não foi possível salvar', description: friendlyDbError(e), variant: 'destructive' }),
  });
}
export function useExcluirIndicador() {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).from('indicadores').delete().eq('id', id).select('id').single(); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['indicadores'] }); toast({ title: 'Cadastro excluído' }); },
    onError: (e: Error) => toast({ title: 'Não foi possível excluir', description: friendlyDbError(e), variant: 'destructive' }),
  });
}

export type Campo = 'operator_id' | 'responsible_technician_id' | 'indicado_por';
/** Os atendimentos de uma pessoa, em lotes, do mais novo para o mais antigo. */
export async function servicosDe(campo: Campo, id: string, sinal?: AbortSignal): Promise<any[]> {
  return applyPropertyOverlay(await fetchAllRows<any>(() => {
    const q = (supabase as any).from('services').select(SERVICE_COLUMNS).eq(campo, id).order('created_at', { ascending: false }).order('id');
    return sinal ? q.abortSignal(sinal) : q;
  }));
}
export const useServicosDe = (campo: Campo, id: string) => useQuery({ queryKey: ['services', 'de', campo, id], queryFn: ({ signal }) => servicosDe(campo, id, signal) });
