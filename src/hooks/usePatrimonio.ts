import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Antes, Bem, Estante, FiltrosBens, Mudanca, Sugestoes, Unidades } from '@/lib/patrimonio';

async function chamar<T>(funcao: string, parametros: object = {}, sinal?: AbortSignal): Promise<T> {
  // As funções novas ainda não estão nos tipos gerados.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (supabase as any).rpc(funcao, parametros), { data, error } = await (sinal ? c.abortSignal(sinal) : c);
  if (error) throw error;
  return data as T;
}
/** Começa com 'patrimony': qualquer gravação de bem renova a tela. */
const chave = (...x: unknown[]) => ['patrimony', 'tela', ...x];

export const useEstante = (f: FiltrosBens, limite: number) => useQuery({ queryKey: chave('estante', f, limite), placeholderData: keepPreviousData, queryFn: ({ signal }) => chamar<Estante>('patrimonio_estante', { _filtros: f, _limite: limite }, signal) });
export const useUnidades = (f: FiltrosBens, limite: number, ligado: boolean) => useQuery({ queryKey: chave('unidades', f, limite), enabled: ligado, placeholderData: keepPreviousData, queryFn: ({ signal }) => chamar<Unidades>('patrimonio_unidades', { _filtros: f, _limite: limite }, signal) });
export const useSugestoes = (ligado: boolean) => useQuery({ queryKey: chave('sugestoes'), enabled: ligado, queryFn: ({ signal }) => chamar<Sugestoes>('patrimonio_sugestoes', {}, signal) });

/** Um bem, com a máquina da Frota ligada a ele. */
export const useBem = (id: string | null) => useQuery({
  queryKey: chave('um', id), enabled: !!id,
  queryFn: async ({ signal }): Promise<{ bem: Bem; maquina: string | null } | null> => {
    const [b, m] = await Promise.all([
      supabase.from('patrimony').select('*').eq('id', id!).abortSignal(signal).maybeSingle(),
      supabase.from('machinery').select('name').eq('patrimony_id', id!).limit(1).abortSignal(signal),
    ]);
    if (b.error) throw b.error;
    if (m.error) throw m.error;
    return b.data ? { bem: b.data as unknown as Bem, maquina: m.data?.[0]?.name ?? null } : null;
  },
});

function useGravar<P, R>(gravar: (p: P) => Promise<R>) {
  const qc = useQueryClient();
  // Renova também quando falha: a recusa costuma ser porque outra pessoa mexeu antes.
  return useMutation({ mutationFn: gravar, onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ['patrimony'] }), qc.invalidateQueries({ queryKey: ['patrimony_transfers'] })]) });
}
/** Muda o bem e grava o histórico juntos. Devolve como estava; null se este envio já tinha chegado. */
export const useMudarDeLugar = () => useGravar((p: { mudanca: string; bem: string; m: Mudanca }) => chamar<Antes | null>('mudar_bem_de_lugar', { _mudanca: p.mudanca, _bem: p.bem, _dia: p.m.dia, _lugar: p.m.lugar, _responsavel: p.m.pessoa, _telefone: p.m.telefone, _estado: p.m.estado, _nota: p.m.nota }));
export const useDesfazerMudanca = () => useGravar((p: { mudanca: string; antes: Antes }) => chamar<boolean>('desfazer_mudanca_do_bem', { _mudanca: p.mudanca, _antes: p.antes }));
