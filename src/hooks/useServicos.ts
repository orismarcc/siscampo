import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { friendlyDbError } from '@/lib/dbErrors';
import { TIPOS_FOTO } from '@/lib/fotosAtendimento';
import { reduzirFoto } from '@/lib/gpsViagem';
import type { Servico } from '@/lib/servicos';

/** Começa com 'services': qualquer gravação de atendimento renova os números. */
export const SERVICOS = ['services', 'servicos'] as const;
const PASTA = 'servico-fotos';

/** Todos os serviços com os números, já somados no banco. */
export const useServicos = () => useQuery({
  queryKey: SERVICOS,
  queryFn: async ({ signal }): Promise<Servico[]> => {
    const { data, error } = await (supabase as any).rpc('servicos_resumo').abortSignal(signal);
    if (error) throw error;
    return data ?? [];
  },
});

/** Endereço de cada foto. Vale uma hora e se renova sozinho antes de vencer. */
export const useFotosDosServicos = (lista: Servico[]) => {
  const caminhos = lista.flatMap((s) => s.foto ?? []).sort();
  return useQuery({
    queryKey: ['servicos_fotos', caminhos], enabled: caminhos.length > 0, staleTime: 50 * 60_000, refetchInterval: 50 * 60_000, placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase.storage.from(PASTA).createSignedUrls(caminhos, 3600);
      if (error) throw error;
      return Object.fromEntries((data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : [])));
    },
  });
};

/** Põe, troca ou tira (sem arquivo) a foto. A antiga só sai depois que a nova está gravada. */
export function useFotoDoServico() {
  const qc = useQueryClient(), { toast } = useToast();
  return useMutation({
    mutationFn: async ({ s, arquivo }: { s: Servico; arquivo: File | null }) => {
      const caixa = supabase.storage.from(PASTA);
      let caminho: string | null = null;
      if (arquivo) {
        if (!TIPOS_FOTO.includes(arquivo.type)) throw new Error('Escolha uma foto JPG, PNG ou WEBP.');
        // Reduz no aparelho: abre rápido depois e não leva o local onde a foto foi tirada.
        const leve = await reduzirFoto(arquivo, 1200), tipo = leve.type || 'image/jpeg';
        if (leve.size > 5 * 1024 * 1024) throw new Error('Esta foto é grande demais. Escolha outra.');
        caminho = `${s.id}/${crypto.randomUUID()}.${tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'}`;
        const { error } = await caixa.upload(caminho, leve, { contentType: tipo, upsert: false });
        if (error) throw error;
      }
      const { error } = await (supabase as any).from('demand_types').update({ foto_path: caminho }).eq('id', s.id).select('id').single();
      if (error) { if (caminho) await caixa.remove([caminho]); throw error; }
      if (s.foto) await caixa.remove([s.foto]).catch(() => undefined);
    },
    onSuccess: (_, { arquivo }) => toast({ title: arquivo ? 'Foto guardada' : 'Foto apagada. Voltou o desenho.' }),
    onError: (e: Error) => toast({ title: 'A foto não mudou', description: friendlyDbError(e), variant: 'destructive' }),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['demand_types'] }); return qc.invalidateQueries({ queryKey: SERVICOS }); },
  });
}
