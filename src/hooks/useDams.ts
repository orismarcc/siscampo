import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useUpdateService } from '@/hooks/useSupabaseData';
import { enviarComprovante, linkDoComprovante } from '@/lib/comprovantes';

export interface MesDams { pago: number; total: number; devolvido: number; devolucoes: number }
export interface ResumoDams {
  ano: number;
  anos: number[];
  meses: MesDams[];
  receber: { valor: number; total: number; feitos: number; valor_feitos: number };
  devolver: { valor: number; total: number; sem_oficio: number };
  confirmar: { valor: number; total: number };
  /** Combustível pago direto no posto: só a quantidade. O valor nunca entra nas contas das DAMs. */
  posto: { total: number; sem_comprovante?: number };
  data_errada: { valor: number; total: number };
}
export type ListaDams = 'pagos' | 'devolvidos' | 'receber' | 'devolver' | 'confirmar' | 'posto' | 'registrar' | 'data_errada';
export interface ItemDam {
  id: string; produtor: string | null; tipo: string | null; lugar: string | null; valor: number | null; dia: string | null; status: string; horas: number | null; pedido_em: string | null;
  dam_valor: number | null; dam_emitida: boolean; comprovante: string | null; comunicado: boolean; motivo: string | null; oficio: string | null; oficio_em: string | null;
  posto: boolean; posto_comprovante: string | null; revisao_do_posto: boolean; informado_por: string | null;
}
interface Pagina { total: number; valor: number; itens: ItemDam[] }
export interface FiltroDams { ano?: number; mes?: number; busca?: string }

const fuso = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const POR_VEZ = 30;

async function pagina(lista: ListaDams, f: FiltroDams, limite: number, pular: number, sinal?: AbortSignal): Promise<Pagina> {
  const consulta = (supabase as any).rpc('dams_lista', { _lista: lista, _ano: f.ano ?? null, _mes: f.mes ?? null, _busca: f.busca?.trim() ?? '', _limite: limite, _pular: pular, _fuso: fuso() });
  const { data, error } = await (sinal ? consulta.abortSignal(sinal) : consulta);
  if (error) throw error;
  return data as Pagina;
}

/** O pedido ficou parado por falta de internet: a tela avisa, em vez de esperar para sempre. */
const semSinal = (q: { fetchStatus: string; isPending: boolean; isPlaceholderData: boolean }) => q.fetchStatus === 'paused' && (q.isPending || q.isPlaceholderData);

// As chaves começam por 'services': qualquer gravação de atendimento já renova as DAMs.
export function useDamsResumo(ano: number) {
  const q = useQuery({
    queryKey: ['services', 'dams', 'resumo', ano],
    queryFn: async ({ signal }) => {
      const { data, error } = await (supabase as any).rpc('dams_resumo', { _ano: ano, _fuso: fuso() }).abortSignal(signal);
      if (error) throw error;
      return data as ResumoDams;
    },
    placeholderData: keepPreviousData,
  });
  return { ...q, isError: q.isError || semSinal(q) };
}

/** Uma lista das DAMs, trazida aos poucos ("Mostrar mais"). */
export function useDamsLista(lista: ListaDams, filtro: FiltroDams, ligada = true) {
  const q = useInfiniteQuery({
    queryKey: ['services', 'dams', lista, filtro],
    queryFn: ({ signal, pageParam }) => pagina(lista, filtro, POR_VEZ, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => { const n = todas.reduce((t, p) => t + p.itens.length, 0); return ultima.itens.length && n < ultima.total ? n : undefined; },
    // Enquanto a busca carrega, fica a lista anterior. Ao trocar de mês, não: seriam pessoas de outro mês.
    placeholderData: (antes, consulta) => {
      const f = consulta?.queryKey[3] as FiltroDams | undefined;
      return f && f.ano === filtro.ano && f.mes === filtro.mes ? antes : undefined;
    },
    enabled: ligada,
  });
  const parado = semSinal(q);
  const paginas = parado ? [] : q.data?.pages ?? [];
  return { ...q, isError: q.isError || parado, itens: paginas.flatMap((p) => p.itens), total: paginas[0]?.total ?? 0, valor: paginas[0]?.valor ?? 0 };
}

/** A lista inteira, para o PDF. Vem em partes de mil. */
export async function buscarListaInteira(lista: ListaDams, filtro: FiltroDams): Promise<ItemDam[]> {
  const itens: ItemDam[] = [];
  for (;;) {
    const p = await pagina(lista, filtro, 1000, itens.length);
    itens.push(...p.itens);
    if (!p.itens.length || itens.length >= p.total) return itens;
  }
}

export type FormaDePagamento = 'dam' | 'posto';

/** Grava um pagamento. O do posto usa só as colunas dele e não encosta em nada da DAM. */
export function useGravarPagamento() {
  const { mutateAsync } = useUpdateService();
  return {
    registrar: async ({ id, forma, valor, data, arquivo }: { id: string; forma: FormaDePagamento; valor: number; data: string; arquivo: File | null }) => {
      const caminho = arquivo && await enviarComprovante(arquivo, forma === 'posto' ? `posto/${id}` : id);
      if (forma === 'posto') return mutateAsync({ id, posto_pago_em: data, posto_valor: valor, posto_revisao_em: null, ...(caminho ? { posto_comprovante: caminho } : {}) });
      return mutateAsync({ id, dam_issued: true, dam_paid: true, dam_paid_at: data, dam_value: valor, ...(caminho ? { dam_receipt_url: await linkDoComprovante(caminho, 60 * 60 * 24 * 3650) } : {}) });
    },
    /** Tira o pagamento do atendimento (ou recusa o que o Coordenador informou). */
    desfazer: (id: string, forma: FormaDePagamento, emRevisao: boolean) => mutateAsync(forma === 'posto'
      ? { id, posto_pago_em: null, posto_valor: null, posto_comprovante: null, posto_revisao_em: null, posto_sem_data: false }
      : emRevisao ? { id, dam_revisao_em: null, dam_revisao_por: null, dam_revisao_pago_em: null, dam_receipt_url: null }
        : { id, dam_paid: false, dam_paid_at: null, dam_receipt_url: null }),
    devolvido: (id: string, data: string, quem: string | null) => mutateAsync({ id, restituicao_status: 'confirmada', restituicao_confirmada_em: `${data}T16:00:00Z`, restituicao_confirmada_por: quem }),
  };
}
