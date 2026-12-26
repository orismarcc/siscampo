import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Assunto, Historia, Mudanca, ParteDoDiario, Passo } from '@/lib/auditoria';

export interface Filtro { passo: Passo; ate: string | null; coluna: string | null; assunto: Assunto | null; modulo: string | null; acao: string | null; busca: string }
const PARTE = 30, SEGUINTES = 100;
type Marca = { em: string; id: string } | null;

async function buscarParte(f: Filtro, limite: number, marca: Marca, sinal?: AbortSignal): Promise<ParteDoDiario> {
  const q = (supabase as any).rpc('auditoria_diario', {
    _ate: f.ate, _passo: f.passo, _coluna: f.coluna, _assunto: f.assunto, _tabela: f.modulo, _acao: f.acao, _busca: f.busca.trim() || null, _limite: limite, _antes: marca?.em ?? null, _antes_id: marca?.id ?? null,
  }), { data, error } = await (sinal ? q.abortSignal(sinal) : q);
  if (error) throw error;
  return data;
}
const marcaDe = (l: Mudanca[]): Marca => (l.length ? { em: l[l.length - 1].em, id: l[l.length - 1].id } : null);

/** O diário, em partes. O banco já filtra, conta e manda os nomes prontos. */
export const useDiario = (f: Filtro) => useInfiniteQuery({
  queryKey: ['auditoria', 'diario', f],
  initialPageParam: null as Marca,
  queryFn: ({ pageParam, signal }) => buscarParte(f, pageParam ? SEGUINTES : PARTE, pageParam, signal),
  getNextPageParam: (ultima: ParteDoDiario, _todas, pedida: Marca) => (ultima.linhas.length < (pedida ? SEGUINTES : PARTE) ? undefined : marcaDe(ultima.linhas)),
  placeholderData: keepPreviousData,
});

/** Para o relatório: tudo o que o filtro mostra, até o limite, em lotes. */
export async function buscarTudo(f: Filtro, limite: number): Promise<ParteDoDiario> {
  const tudo = await buscarParte(f, Math.min(200, limite), null);
  for (let ultima = tudo; ultima.linhas.length === 200 && tudo.linhas.length < limite;) {
    ultima = await buscarParte(f, 200, marcaDe(ultima.linhas));
    tudo.linhas = [...tudo.linhas, ...ultima.linhas]; tudo.nomes = { ...tudo.nomes, ...ultima.nomes };
  }
  return { ...tudo, linhas: tudo.linhas.slice(0, limite) };
}

/** Todos os passos de um registro. O acesso de alguém é guardado pela pessoa, não pela linha. */
export function useHistoria(m: Mudanca | null) {
  const registro = m && (m.tabela === 'user_roles' ? m.ref : m.registro);
  return useQuery({
    queryKey: ['auditoria', 'historia', m?.tabela, registro],
    enabled: !!registro,
    queryFn: async ({ signal }): Promise<Historia> => {
      const { data, error } = await (supabase as any).rpc('auditoria_registro', { _tabela: m!.tabela, _registro: registro }).abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });
}
