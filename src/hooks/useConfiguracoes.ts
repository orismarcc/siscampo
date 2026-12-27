import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAll';
import { descricaoAvi, type AviService } from '@/utils/aviGenerator';

const entre = (de: Date, ate: Date) => ({ de: de.toISOString(), ate: ate.toISOString() });

export interface ContasDoAno { meses: number[]; total: number; semResponsavel: number }
/** Finalizados por mês de um ano. Só a data e o responsável de cada um: nada de dados do produtor. */
export function useContasDoAno(ano: number) {
  return useQuery({
    // Começa por 'services': qualquer gravação de atendimento já renova a conta.
    queryKey: ['services', 'documentos', ano],
    queryFn: async (): Promise<ContasDoAno> => {
      const { de, ate } = entre(new Date(ano, 0, 1), new Date(ano + 1, 0, 1));
      const l = await fetchAllRows<{ id: string; completed_at: string; responsible_technician_id: string | null }>(() => supabase
        .from('services').select('id, completed_at, responsible_technician_id').eq('status', 'completed').gte('completed_at', de).lt('completed_at', ate).order('id'));
      const meses = Array<number>(12).fill(0);
      for (const s of l) meses[new Date(s.completed_at).getMonth()]++;
      return { meses, total: l.length, semResponsavel: l.filter((s) => !s.responsible_technician_id).length };
    },
  });
}

const dois = (n: number) => String(n).padStart(2, '0');
/** As atividades que entram no AVI do mês (1 a 12), da mais antiga para a mais nova. */
export async function atividadesDoMes(ano: number, mes: number): Promise<AviService[]> {
  const { de, ate } = entre(new Date(ano, mes - 1, 1), new Date(ano, mes, 1));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const l = await fetchAllRows<any>(() => supabase
    .from('services').select('id, completed_at, purpose, producers(name), settlements(name), demand_types(name, category)')
    .eq('status', 'completed').gte('completed_at', de).lt('completed_at', ate).order('completed_at').order('id'));
  return l.map((s) => {
    const d = new Date(s.completed_at);
    return {
      description: descricaoAvi({ categoria: s.demand_types?.category || '', tipo: s.demand_types?.name || '', finalidade: s.purpose || '', produtor: s.producers?.name || 'PRODUTOR', assentamento: s.settlements?.name || '' }),
      date: `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`,
    };
  });
}
