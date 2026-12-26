import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { NumeroVivo } from '@/components/vivo';
import { useAssociacoes, useDispensas, useDocumentosAssociacoes, useItensChecklist } from '@/hooks/useAssociacoes';
import type { ResumoPainel } from '@/hooks/usePainel';
import { alertasVencimento } from '@/lib/associacoes';
import { MESES } from '@/lib/painel';
import { cn } from '@/lib/utils';

interface Assunto { id: string; n: number; titulo: string; detalhe: string; botao: string; para: string }
const s = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** Visitas de assistência técnica atrasadas e documentos de associações. Assunto resolvido some da lista. */
export function PedeAtencao({ visitas }: Pick<ResumoPainel, 'visitas'>) {
  const associacoes = useAssociacoes(), itens = useItensChecklist(), docs = useDocumentosAssociacoes(), dispensas = useDispensas();
  const alertas = useMemo(() => alertasVencimento(associacoes.data ?? [], itens.data ?? [], docs.data ?? [], dispensas.data ?? []), [associacoes.data, itens.data, docs.data, dispensas.data]);
  const falhou = associacoes.isError || itens.isError || docs.isError || dispensas.isError;

  const lista: Assunto[] = [];
  if (visitas.total > 0) {
    const [, m, d] = (visitas.mais_antiga ?? '').split('-').map(Number);
    lista.push({ id: 'visitas', n: visitas.total, titulo: s(visitas.total, 'visita de assistência técnica passou da data', 'visitas de assistência técnica passaram da data'),
      detalhe: d ? `${s(visitas.total, 'Era', 'A mais antiga era')} para ${d} de ${MESES[m - 1]}.` : '', botao: 'Remarcar', para: '/services?category=assistencia_tecnica' });
  }
  if (alertas.length) {
    const a = alertas[0], unico = alertas.length === 1;
    const prazo = a.status === 'vencido' ? `venceu há ${Math.abs(a.dias)} ${s(Math.abs(a.dias), 'dia', 'dias')}` : a.dias === 0 ? 'vence hoje' : `vence em ${a.dias} ${s(a.dias, 'dia', 'dias')}`;
    const nome = a.associacao.sigla || a.associacao.nome;
    const mesma = alertas.every((x) => x.associacao.id === a.associacao.id);
    lista.push({ id: 'documentos', n: alertas.length, titulo: unico ? `documento de associação ${prazo}` : 'documentos de associações vencidos ou perto de vencer',
      detalhe: unico ? `${nome}: ${a.titulo}.` : `O primeiro é de ${nome} e ${prazo}.`, botao: s(alertas.length, 'Abrir documento', 'Ver documentos'),
      para: mesma ? `/associacoes/${a.associacao.id}?aba=regularizacao` : '/associacoes' });
  }
  // Sem nada para resolver, a parte inteira some.
  if (!lista.length && !falhou) return null;

  return (
    <section aria-labelledby="pede-atencao">
      <h2 id="pede-atencao" className="mb-2 text-lg font-bold tracking-tight">O que pede atenção</h2>
      {lista.length > 0 && (
        <ul className="overflow-hidden rounded-xl border bg-card">
          {lista.map((a, i) => (
            <li key={a.id} className="vivo-linha vivo-entra border-b last:border-b-0" style={{ '--i': i } as React.CSSProperties}>
              <Link to={a.para} className="group flex items-center gap-x-4 px-4 py-3 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5">
                <span className="min-w-10 shrink-0 text-center text-[28px] font-bold leading-none tracking-tight text-primary"><NumeroVivo texto={String(a.n)} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold leading-snug">{a.titulo}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{a.detalhe}</span>
                </span>
                <span className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'hidden sm:inline-flex')}>{a.botao}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground sm:hidden" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {falhou && <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível conferir os documentos das associações. Recarregue a página.</p>}
    </section>
  );
}
