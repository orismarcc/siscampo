import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { applyPropertyOverlay, SERVICE_COLUMNS } from '@/hooks/useSupabaseData';
import { buscarProdutores } from '@/hooks/useProdutoresPagina';

/** Filtros da tela de Atendimentos. Vazio = sem filtro. */
export interface FiltrosAtendimentos {
  aba: string;
  busca: string;
  ano: string;
  tipo: string;
  categoria: string;
  status: string;
  assentamento: string;
  gleba: string;
  de: string;
  ate: string;
  dam: string;
  /** Mês em que foi finalizado, de 1 a 12. */
  mes?: string;
  /** Id do operador ou do técnico, 'sem', 'desativado' ou 'ninguem' (nem operador, nem técnico). */
  operador?: string;
  /** Grupo dos abertos: 'pagos', 'fila', 'falta_pagar' ou 'sem_dam'. */
  grupo?: string;
}

export interface ResumoAtendimentos {
  ids: string[];
  total: number;
  pular: number;
  abas: { active: number; archived: number; cancelled: number };
  por_tipo: Record<string, number>;
  anos: number[];
  grupos?: { pagos: number; fila: number; falta_pagar: number; sem_dam: number };
  /** Entre os que pagaram e esperam: maior espera em dias e quantos não têm quem atenda. */
  espera?: { maior: number | null; sem_operador: number; desativado: number };
  fila_por_operador?: Record<string, number>;
}

const LOTE = 200;
const SEM_RESULTADO: ResumoAtendimentos = {
  ids: [], total: 0, pular: 0, abas: { active: 0, archived: 0, cancelled: 0 }, por_tipo: {}, anos: [],
};

function emLotes(ids: string[]): string[][] {
  const lotes: string[][] = [];
  for (let i = 0; i < ids.length; i += LOTE) lotes.push(ids.slice(i, i + LOTE));
  return lotes;
}

/**
 * Atendimentos pelos ids, na ordem pedida, com o cadastro (e o CPF) dos seus produtores.
 * Chegam juntos de propósito: ofício e comunicado usam o CPF. Se ele falhar, a busca
 * inteira falha e é repetida — nunca sai documento com o CPF em branco por atraso.
 */
export async function buscarAtendimentos(ids: string[], sinal?: AbortSignal): Promise<{ servicos: any[]; produtores: any[] }> {
  const ler = async (consulta: any): Promise<any[]> => {
    const { data, error } = await (sinal ? consulta.abortSignal(sinal) : consulta);
    if (error) throw error;
    return data ?? [];
  };
  const servicos: any[] = [];
  for (const lote of emLotes(ids)) servicos.push(...await ler(supabase.from('services').select(SERVICE_COLUMNS).in('id', lote)));
  const porId = new Map(applyPropertyOverlay(servicos).map((s: any) => [s.id, s]));

  const produtores = await buscarProdutores([...new Set(servicos.map((s) => s.producer_id as string))], sinal);
  return { servicos: ids.map((id) => porId.get(id)).filter(Boolean), produtores };
}

async function resumo(filtros: FiltrosAtendimentos, ordem: string, limite: number | null, pular: number, sinal?: AbortSignal): Promise<ResumoAtendimentos> {
  const { aba, ...resto } = filtros;
  const consulta = (supabase as any).rpc('atendimentos_pagina', {
    _aba: aba,
    _filtros: { ...resto, fuso: Intl.DateTimeFormat().resolvedOptions().timeZone },
    _ordem: ordem,
    _limite: limite,
    _pular: pular,
  });
  const { data, error } = await (sinal ? consulta.abortSignal(sinal) : consulta);
  if (error) throw error;
  return data ?? SEM_RESULTADO;
}

/** A página aberta, já filtrada, contada e ordenada pelo banco. */
export function useAtendimentosPagina(filtros: FiltrosAtendimentos, ordem: string, pagina: number, porPagina: number) {
  return useQuery({
    // Começa por 'services': qualquer gravação de atendimento já renova esta lista.
    queryKey: ['services', 'pagina', filtros, ordem, pagina, porPagina],
    queryFn: async ({ signal }) => {
      const r = await resumo(filtros, ordem, porPagina, (pagina - 1) * porPagina, signal);
      return { ...r, ...(await buscarAtendimentos(r.ids, signal)) };
    },
    placeholderData: keepPreviousData,
  });
}

/** Um atendimento só (ficha aberta), sempre em dia mesmo fora da página atual. */
export function useAtendimento(id: string | null | undefined) {
  return useQuery({
    queryKey: ['services', 'ficha', id],
    queryFn: ({ signal }) => buscarAtendimentos([id as string], signal),
    enabled: !!id,
  });
}

/** Todos os atendimentos do filtro atual, para os relatórios em PDF. */
export async function buscarTodosDoFiltro(filtros: FiltrosAtendimentos, ordem: string) {
  const r = await resumo(filtros, ordem, null, 0);
  return buscarAtendimentos(r.ids);
}
