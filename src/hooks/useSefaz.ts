import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Achados, Ano, DadosDaPessoa, Ficha, Lista, Registro, Resposta, Semana } from '@/lib/sefaz';

// As funções novas ainda não estão nos tipos gerados.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const banco = supabase as any;
async function chamar<T>(funcao: string, parametros: object, sinal?: AbortSignal): Promise<T> {
  const c = banco.rpc(funcao, parametros), { data, error } = await (sinal ? c.abortSignal(sinal) : c);
  if (error) throw error;
  return data as T;
}
/** Começa com 'sefaz_services': a gravação pela tela antiga também renova esta. */
const chave = (...x: unknown[]) => ['sefaz_services', 'tela', ...x];

const achar = (busca: string, dia: string, limite: number) => ({ queryKey: chave('achar', busca, dia, limite), queryFn: ({ signal }: { signal?: AbortSignal }) => chamar<Achados>('sefaz_achar', { _busca: busca, _dia: dia, _limite: limite }, signal) });
export const useAchar = (busca: string, dia: string, limite: number, ligado = true) => useQuery({ ...achar(busca, dia, limite), enabled: ligado, placeholderData: keepPreviousData });
/** Procura já, sem esperar a digitação parar. */
export const acharAgora = (qc: QueryClient, busca: string, dia: string, limite: number) => qc.fetchQuery({ ...achar(busca, dia, limite), staleTime: 0 });
/** Enquanto busca, mantém a lista anterior só se for do mesmo período: a soma de outro dia não aparece aqui. */
export const useLista = (de: string, ate: string, busca: string, limite: number) => useQuery<Lista>({ queryKey: chave('lista', de, ate, busca, limite), placeholderData: (a, q) => (q?.queryKey[3] === de && q.queryKey[4] === ate ? a : undefined), queryFn: ({ signal }) => chamar<Lista>('sefaz_lista', { _de: de, _ate: ate, _busca: busca, _limite: limite }, signal) });
export const useSemana = (dia: string) => useQuery({ queryKey: chave('semana', dia), placeholderData: keepPreviousData, queryFn: ({ signal }) => chamar<Semana>('sefaz_semana', { _dia: dia }, signal) });
export const useAno = (ano: number) => useQuery({ queryKey: chave('ano', ano), queryFn: ({ signal }) => chamar<Ano>('sefaz_ano', { _ano: ano }, signal) });
export const useFicha = (id: string | null, limite: number) => useQuery<Ficha | null>({ queryKey: chave('ficha', id, limite), enabled: !!id, placeholderData: (a) => (a?.id === id ? a : undefined), queryFn: ({ signal }) => chamar<Ficha | null>('sefaz_pessoa', { _pessoa: id, _limite: limite }, signal) });

/** Os dados completos, com o documento: só quando alguém vai editar. */
export const usePessoaParaEditar = (id: string | null) => useQuery({
  queryKey: chave('editar', id), enabled: !!id, gcTime: 0, staleTime: 0,
  queryFn: async ({ signal }): Promise<DadosDaPessoa | null> => { const { data, error } = await banco.from('sefaz_producers').select('name, cpf, phone, settlement_id, location').eq('id', id).abortSignal(signal).maybeSingle(); if (error) throw error; return data; },
});

const SUMIU = { message: 'SEFAZ: este atendimento já foi mudado ou tirado por outra pessoa. A lista foi atualizada.' };
function useGravar<P, R>(gravar: (p: P) => Promise<R>) {
  const qc = useQueryClient();
  // Renova também quando falha: a recusa costuma ser porque outra pessoa mexeu antes.
  return useMutation({ mutationFn: gravar, onSettled: () => Promise.all(['sefaz_services', 'sefaz_producers', 'sefaz_comprovantes'].map((k) => qc.invalidateQueries({ queryKey: [k] }))) });
}
/** `envio` vem do aparelho: mandar de novo não repete. */
export const useRegistrar = () => useGravar((p: { envio: string; pessoa: string; r: Registro; mesmoAssim?: boolean }) => chamar<Resposta>('sefaz_registrar', { _registro: p.envio, _pessoa: p.pessoa, _dia: p.r.dia, _tipo: p.r.tipo, _quantas: p.r.quantas, _nota: p.r.nota, _mesmo_assim: !!p.mesmoAssim }));

type Linha = Record<string, unknown> & { id: string; updated_at: string };
/** Tira e devolve as linhas inteiras, para poder desfazer. */
export const useTirar = () => useGravar(async (ids: string[]): Promise<Linha[]> => { const { data, error } = await banco.from('sefaz_services').delete().in('id', ids).select(); if (error) throw error; if (!data?.length) throw SUMIU; return data; });
export const useDevolver = () => useGravar(async (linhas: Linha[]) => { const { error } = await banco.from('sefaz_services').insert(linhas); if (error) throw error; });
/** Muda um atendimento. Com `versao`, só se ninguém mexeu nele depois. */
export const useMudar = () => useGravar(async (p: { id: string; r: Omit<Registro, 'quantas'>; versao?: string }): Promise<string> => {
  let c = banco.from('sefaz_services').update({ service_type: p.r.tipo, service_date: p.r.dia, notes: p.r.nota.trim() || null }).eq('id', p.id);
  if (p.versao) c = c.eq('updated_at', p.versao);
  const { data, error } = await c.select('updated_at').maybeSingle();
  if (error) throw error;
  if (!data) throw SUMIU;
  return data.updated_at;
});
/** Cria ou edita a pessoa. Devolve o id. */
export const useGuardarPessoa = () => useGravar(async (p: { id: string | null; dados: Partial<DadosDaPessoa> }): Promise<string> => {
  if (p.id && !Object.keys(p.dados).length) return p.id;
  const t = banco.from('sefaz_producers'), { data, error } = await (p.id ? t.update(p.dados).eq('id', p.id) : t.insert(p.dados)).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw { message: 'SEFAZ: esta pessoa não existe mais. A lista foi atualizada.' };
  return data.id;
});
export const useExcluirPessoa = () => useGravar(async (id: string) => { const { error } = await banco.from('sefaz_producers').delete().eq('id', id); if (error) throw error; });
