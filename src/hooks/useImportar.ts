import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Achado, Listas, Nome } from '@/lib/importar';

// As funções novas ainda não estão nos tipos gerados.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const banco = supabase as any;
async function ler<T>(c: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> { const { data, error } = await c; if (error) throw error; return data as T; }
const nomes = (l: { id: string; name: string | null; is_active?: boolean | null }[]): Nome[] => l.filter((x) => x.name).map((x) => ({ id: x.id, name: x.name!, ativo: x.is_active !== false }));

/** Os nomes do cadastro, para casar com o que está escrito na planilha. */
export const useListas = () => useQuery({
  queryKey: ['importar', 'listas'], staleTime: 60000,
  queryFn: async (): Promise<Listas> => {
    const [servicos, assentamentos, maquinas, operadores, tecnicos] = await Promise.all([
      ler<Nome[]>(banco.from('demand_types').select('id, name, is_active').order('name')), ler<Nome[]>(banco.from('settlements').select('id, name').order('name')),
      ler<Nome[]>(banco.from('machinery').select('id, name, is_active').order('name')), ler<{ is_active: boolean; profiles: Nome | null }[]>(banco.from('user_roles').select('is_active, profiles!user_id(id, name)').eq('role', 'operator')),
      ler<Nome[]>(banco.from('responsible_technicians').select('id, name').order('name'))]);
    return { servicos: nomes(servicos), assentamentos: nomes(assentamentos), maquinas: nomes(maquinas), operadores: nomes(operadores.flatMap((o) => (o.profiles ? [{ ...o.profiles, is_active: o.is_active }] : []))), tecnicos: nomes(tecnicos) };
  },
});

/** Um resumo curto do que foi perguntado, para o CPF não ficar na chave guardada. */
const resumo = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return `${t.length}-${h}`; };
/** Quem já está no cadastro e o que já está no sistema. `envio` separa um arquivo do outro. */
export const useConferir = (envio: string, linhas: object[] | null) => useQuery<Achado[]>({
  queryKey: ['importar', 'conferir', envio, linhas && resumo(JSON.stringify(linhas))], enabled: !!linhas, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false,
  placeholderData: (a, q) => (q?.queryKey[2] === envio ? a : undefined),
  queryFn: ({ signal }) => ler<Achado[]>(banco.rpc('importar_conferir', { _linhas: linhas }).abortSignal(signal)),
});

export interface Gravado { total: number; novos: number; repetidas: number[]; ja_enviado: boolean }
/** Grava tudo ou nada. Mandar de novo com o mesmo `envio` não repete. */
export function useImportar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { envio: string; linhas: object[] }) => ler<Gravado>(banco.rpc('importar_atendimentos', { _envio: p.envio, _linhas: p.linhas })),
    // As outras telas mostram os novos. A conferência só se renova quando algo já existia: se a internet caiu, dá para tocar de novo.
    onSettled: (x) => { for (const k of [['services'], ['producers'], ['locations'], ...(x?.repetidas.length ? [['importar', 'conferir']] : [])]) void qc.invalidateQueries({ queryKey: k }); },
  });
}
