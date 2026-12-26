import { UserX } from 'lucide-react';
import { useOperators } from '@/hooks/useOperatorData';
import { cn } from '@/lib/utils';

/**
 * Aviso no atendimento ABERTO cujo operador foi desativado: ninguém o vê na fila
 * do celular até alguém reatribuir. O atendimento continua com o operador — se a
 * conta for reativada, tudo volta como estava. Finalizados não recebem o aviso.
 */
export function OperadorDesativado({ operatorId, status, className }: {
  operatorId?: string | null; status: string; className?: string;
}) {
  const { data: operators = [] } = useOperators();
  const aberto = status !== 'completed' && status !== 'cancelled';
  if (!operatorId || !aberto || operators.find((o) => o.id === operatorId)?.is_active !== false) return null;
  return (
    <span
      title="Ninguém vê este atendimento na fila do celular. Escolha outro operador."
      className={cn('inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive', className)}
    >
      <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden /> Operador desativado
    </span>
  );
}
