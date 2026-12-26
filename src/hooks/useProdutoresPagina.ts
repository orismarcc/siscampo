import { useEffect } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PRODUCER_COLUMNS, useProducers } from '@/hooks/useSupabaseData';
import { toast } from '@/hooks/use-toast';

const LOTE = 200;

async function ler(consulta: any, sinal?: AbortSignal): Promise<any> {
  const { data, error } = await (sinal ? consulta.abortSignal(sinal) : consulta);
  if (error) throw error;
  return data;
}

/**
 * Cadastro dos produtores, na ordem pedida, já com o CPF. Chegam juntos de propósito:
 * se o CPF falhar, a busca inteira falha e é repetida — nunca aparece em branco por atraso.
 */
export async function buscarProdutores(ids: string[], sinal?: AbortSignal): Promise<any[]> {
  const porId = new Map<string, any>();
  for (let i = 0; i < ids.length; i += LOTE) {
    const lote = ids.slice(i, i + LOTE);
    const [cadastro, cpfs] = await Promise.all([
      ler(supabase.from('producers').select(PRODUCER_COLUMNS).in('id', lote), sinal),
      ler((supabase as any).rpc('admin_producer_cpfs').in('id', lote), sinal),
    ]);
    const cpfPorId = new Map((cpfs ?? []).map((c: any) => [c.id, c.cpf ?? null]));
    (cadastro ?? []).forEach((p: any) => porId.set(p.id, { ...p, cpf: cpfPorId.get(p.id) ?? null }));
  }
  return ids.map((id) => porId.get(id)).filter(Boolean);
}

/** Filtros da tela de Produtores. Vazio = sem filtro. */
export interface FiltrosProdutores { busca: string; assentamento: string; gleba: string }

async function resumo(filtros: FiltrosProdutores, limite: number | null, pular: number, sinal?: AbortSignal) {
  const r = await ler((supabase as any).rpc('produtores_pagina', { _filtros: filtros, _limite: limite, _pular: pular }), sinal);
  return r as { ids: string[]; total: number; pular: number };
}

/** A página aberta, já buscada e contada pelo banco. */
export function useProdutoresPagina(filtros: FiltrosProdutores, pagina: number, porPagina: number) {
  return useQuery({
    // Começa por 'producers': qualquer gravação de produtor já renova esta lista.
    queryKey: ['producers', 'pagina', filtros, pagina, porPagina],
    queryFn: async ({ signal }) => {
      const r = await resumo(filtros, porPagina, (pagina - 1) * porPagina, signal);
      return { ...r, produtores: await buscarProdutores(r.ids, signal) };
    },
    placeholderData: keepPreviousData,
  });
}

/** Ids de todos os produtores do filtro (para "Selecionar todos"). */
export async function idsDoFiltro(filtros: FiltrosProdutores): Promise<string[]> {
  return (await resumo(filtros, null, 0)).ids;
}

/**
 * Cadastro completo para um formulário, baixado só quando ele é aberto.
 * O formulário só deve aparecer quando `pronto`: ao salvar, ele copia dados do produtor
 * (assentamento, localidade), que não podem ir em branco por atraso.
 */
export function useProdutoresDoFormulario(aberto: boolean, fechar: () => void) {
  const { data: produtores, isError } = useProducers({ enabled: aberto });
  const falhou = aberto && !produtores && isError;
  useEffect(() => {
    if (!falhou) return;
    fechar();
    toast({ title: 'Não foi possível abrir o formulário', description: 'O cadastro de produtores não carregou. Confira a internet e tente de novo.', variant: 'destructive' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [falhou]);
  return { produtores: produtores as any[] | undefined, pronto: aberto && !!produtores };
}
