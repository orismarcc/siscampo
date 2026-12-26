import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { chaveDoDia, outroMes, type DadosDoMes } from '@/lib/calendario';
import { fetchAllRows } from '@/lib/fetchAll';

const COLUNAS = 'id, status, completed_at, created_at, started_at, appointment_date, scheduled_date, dam_paid, dam_paid_at, posto_pago_em, posto_sem_data, posto_revisao_em, worked_hours, operator_id, producers(name), demand_types(name), settlements(name), operador:profiles!operator_id(name), responsible_technicians(name)';
const ler = (filtro: (q: any) => any, sinal?: AbortSignal) => fetchAllRows<any>(() => { const q = filtro((supabase as any).from('services').select(COLUNAS)).order('id'); return sinal ? q.abortSignal(sinal) : q; });

/** Só o que aparece no mês: feitos, marcados e pedidos novos, mais o que está em execução agora. */
export function useCalendario(mes: string) {
  return useQuery({
    // Começa por 'services': qualquer gravação de atendimento já renova o mês.
    queryKey: ['services', 'calendario', mes],
    queryFn: async ({ signal }): Promise<DadosDoMes & { mes: string }> => {
      const inicio = new Date(`${mes}-01T00:00:00`).toISOString(), proximo = outroMes(mes, 1), fim = new Date(`${proximo}-01T00:00:00`).toISOString();
      const [feito, novo, marcado, execucao] = await Promise.all([
        ler((q) => q.eq('status', 'completed').gte('completed_at', inicio).lt('completed_at', fim), signal),
        ler((q) => q.gte('created_at', inicio).lt('created_at', fim), signal),
        ler((q) => q.in('status', ['pending', 'proximo']).gte('appointment_date', `${mes}-01`).lt('appointment_date', `${proximo}-01`), signal),
        mes === chaveDoDia(new Date()).slice(0, 7) ? ler((q) => q.eq('status', 'in_progress'), signal) : [],
      ]);
      return { mes, feito, novo, marcado, execucao };
    },
    placeholderData: keepPreviousData,
  });
}

/** Quem ainda não tem data, ou tem uma que já passou. Só busca com a janela aberta. */
export function useSemData(aberta: boolean) {
  const hoje = chaveDoDia(new Date());
  return useQuery({
    queryKey: ['services', 'sem-data', hoje],
    enabled: aberta,
    queryFn: ({ signal }) => ler((q) => q.in('status', ['pending', 'proximo']).or(`appointment_date.is.null,appointment_date.lt.${hoje}`), signal),
  });
}
