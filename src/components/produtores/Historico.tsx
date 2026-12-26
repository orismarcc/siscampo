import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { SITUACOES } from '@/components/colaboradores/Pecas';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, NumeroVivo } from '@/components/vivo';
import { dataCurta } from '@/lib/dams';
import { escrever, nomeDaUnidade, numero, somar, type Medida, type Passo } from '@/lib/produtores';
import { cn } from '@/lib/utils';

const POUCOS = 8;
const Medidas = ({ l }: { l: Medida[] }) => <span className="pro-med">{l.map((m) => <span key={m.unidade}><b>{numero(m.valor)}</b> {nomeDaUnidade(m.unidade, m.valor)}</span>)}</span>;
const nomeDoEstado = (p: Passo) => (p.tipo === 'entrega' && p.estado === 'completed' ? 'Entregue' : SITUACOES[p.estado].nome);

function Linha({ p }: { p: Passo }) {
  const ir = useNavigate(), cancelado = p.estado === 'cancelled';
  return (
    <button type="button" className="pro-passo" onClick={() => ir(p.tipo === 'entrega' ? `/deliveries?detail=${p.id}` : `/services?detail=${p.id}`)}>
      <span className="grid min-w-0 gap-1.5">
        <strong className={cn('break-words text-[17px] leading-tight', cancelado && 'text-foreground/70 line-through')}>{p.nome}</strong>
        <span className="text-[15px] leading-snug">{nomeDoEstado(p)}{p.estado === 'completed' || cancelado ? '' : ', pedido'} em {dataCurta(p.dia)}{p.lugar && <span className="block text-foreground/75">Propriedade: {p.lugar}</span>}{p.lotes.length > 0 && <span className="block text-foreground/75">Lote: {p.lotes.join(', ')}</span>}</span>
        {p.medidas.length > 0 && <Medidas l={p.medidas} />}
        {p.falta.length > 0 && <span className="text-[15px] font-medium text-[hsl(32_95%_28%)]">Sem {p.falta.join(' e sem ')} no registro</span>}
        {p.pagamento && <span className={cn('text-[15px]', p.pagamento.alerta ? 'font-semibold text-destructive' : 'text-foreground/75')}>{p.pagamento.texto}</span>}
      </span>
      <span className="pro-abrir">Abrir<ChevronRight aria-hidden className="vivo-gesto gesto-anda h-[18px] w-[18px]" /></span>
    </button>
  );
}

/** O que a Secretaria já fez para ele, passo a passo, e a soma. */
export function Historico({ passos, carregando, erro, tentar }: { passos: Passo[]; carregando: boolean; erro: boolean; tentar: () => void }) {
  const [tudo, setTudo] = useState(false), soma = useMemo(() => somar(passos), [passos]), vistos = tudo || passos.length <= POUCOS + 2 ? passos : passos.slice(0, POUCOS);
  if (erro) return <p role="alert" className="rounded-xl border-[1.5px] p-4">Não foi possível carregar o histórico. Nada foi apagado. <button type="button" className="min-h-11 font-semibold underline" onClick={tentar}>Tentar de novo</button></p>;
  if (carregando) return <div role="status" aria-label="Carregando o histórico" className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>;
  if (!passos.length) return <p className="rounded-xl border-[1.5px] border-dashed p-4 text-foreground/75">Nenhum atendimento nem entrega ainda.</p>;
  return (
    <>
      <ol className="pro-hist">{vistos.map((p, i) => <li key={p.tipo + p.id} className="vivo-entra" style={{ '--i': i, '--tom': `var(--tom-${SITUACOES[p.estado].tom})` } as React.CSSProperties}><Linha p={p} /></li>)}</ol>
      {vistos.length < passos.length && <button type="button" onClick={() => setTudo(true)} className="vivo-tecla mt-3 min-h-12 w-full rounded-xl border-[1.5px] bg-card text-[15px] font-semibold">Ver os outros {passos.length - vistos.length}</button>}
      {soma.vezes > 0 && (
        <section className="pro-soma" aria-label="Soma do que foi finalizado">
          <h3>Soma do que foi finalizado</h3>
          {soma.total.length > 0 && <Casas className="rounded-none border-x-0 border-b-[1.5px] border-t-0 [&>*]:!flex-[1_1_112px]">{soma.total.map((m) => (
            <p key={m.unidade} className="px-3.5 py-2.5"><b className="block whitespace-nowrap text-[27px] leading-tight tracking-tight"><NumeroVivo texto={numero(m.valor)} /></b><span className="text-[15px]">{nomeDaUnidade(m.unidade, m.valor)}</span></p>))}</Casas>}
          <ul>{soma.grupos.map((g) => (
            <li key={g.tipo + g.nome} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3.5 py-2.5 [&+li]:border-t">
              <span className="font-semibold">{g.nome} <span className="font-normal text-foreground/75">{g.vezes === 1 ? '1 vez' : `${g.vezes} vezes`}</span></span>
              <span className="text-[15px]">{g.medidas.map(escrever).join(', ') || 'sem medida'}</span>
            </li>))}</ul>
          {soma.faltam.length > 0 && <p className="border-t bg-[hsl(42_100%_92%)] px-3.5 py-2.5 text-[15px] text-[hsl(43_100%_18%)]">Tem {soma.faltam.map((f) => `${f.n} sem ${f.oque}`).join(' e ')} no registro. A soma pode ser maior.</p>}
        </section>
      )}
    </>
  );
}

