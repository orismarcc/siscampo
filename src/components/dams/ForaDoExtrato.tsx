import { CalendarX, ChevronRight, CircleCheck, Clock, Fuel, Undo2, type LucideIcon } from 'lucide-react';
import { NumeroVivo } from '@/components/vivo';
import type { ListaDams, ResumoDams } from '@/hooks/useDams';
import { dinheiro } from '@/lib/dams';
import { cn } from '@/lib/utils';

const n = (v: number, um: string, varios: string) => `${v} ${v === 1 ? um : varios}`;

const VERDE = 'bg-primary/10 text-primary', AMBAR = 'bg-amber-200/60 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200', VERMELHO = 'bg-destructive/10 text-red-800 dark:text-red-300';
const DESENHO: Partial<Record<ListaDams, [LucideIcon, string]>> = { receber: [Clock, AMBAR], devolver: [Undo2, VERMELHO], confirmar: [CircleCheck, AMBAR], posto: [Fuel, VERDE], data_errada: [CalendarX, VERMELHO] };

/** O que não está no recebido: falta receber, falta devolver, falta confirmar e o que foi pago no posto. */
export function ForaDoExtrato({ r, abrir }: { r: ResumoDams; abrir: (l: ListaDams) => void }) {
  const linhas: { id: ListaDams; nome: string; valor: string; detalhe: string }[] = [
    { id: 'receber', nome: 'A receber', valor: dinheiro(r.receber.valor), detalhe: r.receber.total ? `${n(r.receber.total, 'atendimento', 'atendimentos')}, ${r.receber.feitos} com o serviço já feito` : 'Ninguém devendo' },
    { id: 'devolver', nome: 'A devolver', valor: dinheiro(r.devolver.valor), detalhe: r.devolver.total ? `${n(r.devolver.total, 'cancelado', 'cancelados')}, ${r.devolver.sem_oficio} ainda sem ofício` : 'Nada para devolver' },
    { id: 'confirmar', nome: 'Para confirmar', valor: String(r.confirmar.total), detalhe: r.confirmar.total ? 'Informado pelo Coordenador' : 'Nenhum pagamento em revisão' },
    { id: 'posto', nome: 'Pago no posto', valor: n(r.posto.total, 'serviço', 'serviços'), detalhe: `${r.posto.sem_comprovante ? `${r.posto.sem_comprovante} sem comprovante. ` : ''}Não soma no recebido` },
  ];
  if (r.data_errada.total) linhas.push({ id: 'data_errada', nome: 'Com a data errada', valor: dinheiro(r.data_errada.valor), detalhe: 'Fora de todos os meses até corrigir a data' });
  return (
    <section aria-labelledby="fora-do-extrato">
      <h2 id="fora-do-extrato" className="mb-1 text-lg font-bold tracking-tight">Fora do extrato</h2>
      <ul>
        {linhas.map((l, i) => {
          const [Icone, tom] = DESENHO[l.id]!;
          return (
          <li key={l.id} className="vivo-entra border-b" style={{ '--i': i + 2 } as React.CSSProperties}>
            <button type="button" onClick={() => abrir(l.id)} className="group flex min-h-16 w-full items-center gap-3 rounded py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none', tom, l.id === 'confirmar' && r.confirmar.total > 0 && 'vivo-pulso')}><Icone className="h-5 w-5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block text-base font-semibold">{l.nome}</span><span className="block text-sm text-muted-foreground">{l.detalhe}</span></span>
              <span className="shrink-0 text-base font-bold"><NumeroVivo texto={l.valor} /></span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
            </button>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
