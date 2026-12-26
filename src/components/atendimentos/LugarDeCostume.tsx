import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

/** Operador de outro lugar: pode ir só desta vez ou, marcando aqui, passar a atender o assentamento. */
export function LugarDeCostume({ assentamento, sempre, mudar, className }: {
  assentamento?: string; sempre: boolean; mudar: (v: boolean) => void; className?: string;
}) {
  return (
    <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-lg p-3 text-sm font-medium animate-in fade-in-0 duration-200 motion-reduce:animate-none', className)}>
      <Checkbox checked={sempre} onCheckedChange={(v) => mudar(v === true)} className="h-5 w-5" />
      Passar a atender {assentamento || 'este assentamento'} sempre
    </label>
  );
}
