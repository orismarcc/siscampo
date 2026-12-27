import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Antes, Filas } from '@/lib/filas';

async function chamar<T>(funcao: string, parametros: object = {}, sinal?: AbortSignal): Promise<T> {
  // As funções novas ainda não estão nos tipos gerados.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (supabase as any).rpc(funcao, parametros), { data, error } = await (sinal ? c.abortSignal(sinal) : c);
  if (error) throw error;
  return data as T;
}

/** Começa com 'services': qualquer gravação de atendimento renova a tela. */
export const useFilas = () => useQuery({ queryKey: ['services', 'filas'], queryFn: ({ signal }) => chamar<Filas>('fila_dos_operadores', {}, signal) });

function useGravar<P, R>(gravar: (p: P) => Promise<R>) {
  const qc = useQueryClient();
  // Renova também quando falha: a recusa costuma ser porque outra pessoa mexeu antes.
  return useMutation({ mutationFn: gravar, onSettled: () => { void qc.invalidateQueries({ queryKey: ['custo_maquinas'] }); return qc.invalidateQueries({ queryKey: ['services'] }); } });
}
/** Passa todos ou nenhum. Devolve como estavam. */
export const usePassar = () => useGravar((p: { ids: string[]; para: string }) => chamar<Antes[]>('passar_atendimentos', { _ids: p.ids, _para: p.para }));
/** Devolve quantos voltaram: o que já começou fica com quem começou. */
export const useDesfazer = () => useGravar((p: { antes: Antes[]; de: string }) => chamar<number>('desfazer_passagem', { _antes: p.antes, _de: p.de }));
