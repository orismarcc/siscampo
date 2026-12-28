// Dados do Caderno da associação. O banco só entrega o que é desta associação.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { friendlyDbError } from '@/lib/dbErrors';
import { fetchAllRows } from '@/lib/fetchAll';
import type { AtendimentoAssociacao } from '@/lib/associacoes';
import type { Associado, Opcoes } from '@/lib/caderno';

// Tabelas novas ainda não estão nos tipos gerados do Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const useOpcoes = () => useQuery({
  queryKey: ['caderno', 'opcoes'],
  queryFn: async () => { const { data, error } = await db.rpc('opcoes_do_caderno'); if (error) throw error; return data as Opcoes | null; },
});
export const useAssociados = (associacaoId?: string) => useQuery({
  queryKey: ['caderno', 'produtores', associacaoId ?? 'meus'],
  queryFn: () => fetchAllRows<Associado>(() => {
    const q = db.from('associacao_produtores').select('*').order('nome').order('id');
    return associacaoId ? q.eq('associacao_id', associacaoId) : q;
  }),
});
export const useMeusAtendimentos = () => useQuery({
  queryKey: ['caderno', 'atendimentos'],
  queryFn: () => fetchAllRows<AtendimentoAssociacao>(() => db.from('associacao_atendimentos').select('*').order('data_atendimento', { ascending: false }).order('id')),
});

export const MUDOU = 'Outra pessoa mudou este registro. Feche, confira e tente de novo.';

/**
 * Grava um registro do caderno. `id` vem do formulário: se a resposta se perder e
 * a pessoa tocar de novo, não duplica. Na edição só grava se ninguém mudou antes.
 */
export function useGravar(tabela: 'associacao_produtores' | 'associacao_atendimentos', sucesso: string) {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, antes, dados }: { id: string; antes?: string; dados: Record<string, unknown> }) => {
      if (antes) {
        const { data, error } = await db.from(tabela).update(dados).eq('id', id).eq('updated_at', antes).select('id');
        if (error) throw error;
        if (!data?.length) throw new Error(MUDOU);
        return;
      }
      const { error } = await db.from(tabela).insert({ id, ...dados });
      // Mesma ficha enviada de novo: já está gravada.
      if (error && !(error.code === '23505' && `${error.message}`.includes('_pkey'))) throw error;
    },
    onSuccess: () => { toast({ title: sucesso }); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['caderno'] }),
    onError: (e: { code?: string; message?: string }) => toast({
      title: 'Não foi salvo', variant: 'destructive',
      description: e.code === '23505' ? 'Já existe um produtor com este CPF no seu cadastro.' : e.message === MUDOU ? MUDOU : friendlyDbError(e),
    }),
  });
}

export function useApagarAtendimento() {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => { const { error } = await db.from('associacao_atendimentos').delete().eq('id', id); if (error) throw error; },
    onSuccess: () => { toast({ title: 'Atendimento apagado' }); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['caderno'] }),
    onError: (e: Error) => toast({ title: 'Não foi apagado', description: friendlyDbError(e), variant: 'destructive' }),
  });
}
