import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Contorno, semMovimento } from '@/components/vivo';
import { iniciais, type Numeros, type Pessoa } from '@/lib/colaboradores';

/** Como cada situação aparece em toda a tela. */
export const SITUACOES = {
  completed: { nome: 'Finalizado', tom: 'verde' }, in_progress: { nome: 'Em execução', tom: 'azul' }, proximo: { nome: 'Próximo', tom: 'lilas' },
  pending: { nome: 'Esperando', tom: 'ambar' }, cancelled: { nome: 'Cancelado', tom: 'cinza' },
} as const;
export const Etiqueta = ({ tom, children }: { tom: string; children: ReactNode }) => <span data-tom={tom} className="col-etiqueta"><span className="col-ponto" aria-hidden />{children}</span>;

export function Foto({ p, tamanho, luz, id }: { p: Pick<Pessoa, 'nome' | 'foto' | 'ativo'>; tamanho: number; luz?: boolean; id?: string }) {
  const [falhou, setFalhou] = useState<string | null>(null);
  return (
    <span className="col-foto" data-ativo={p.ativo} data-foto={id} style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.36 }} aria-hidden>
      {p.foto && falhou !== p.foto ? <img src={p.foto} alt="" loading="lazy" decoding="async" onError={() => setFalhou(p.foto)} /> : iniciais(p.nome)}
      {luz && <Contorno key={p.nome} />}
    </span>
  );
}

/** A foto grande da ficha sai de cima da foto tocada na lista. */
export function FotoDaFicha({ p }: { p: Pessoa }) {
  const eu = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const b = eu.current?.getBoundingClientRect(), a = document.querySelector(`[data-foto="${p.chave}"]`)?.getBoundingClientRect();
    if (!a?.width || !b?.width || !eu.current?.animate || semMovimento() || innerWidth < 1100 || a.bottom < 0 || a.top > innerHeight) return;
    eu.current.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3, 1.2, .4, 1)' });
  }, [p.chave]);
  return <span ref={eu} className="relative z-10 block origin-top-left"><Foto p={p} tamanho={92} luz /></span>;
}

/** Barra única: finalizados, em execução, esperando e cancelados. O texto ao lado diz os números. */
export function Partes({ n }: { n: Numeros }) {
  const l = [['verde', n.feitos], ['azul', n.execucao], ['ambar', n.esperando], ['cinza', n.cancelados]] as const;
  return <span className="col-parte" aria-hidden>{l.map(([tom, v]) => v > 0 && <i key={tom} data-tom={tom} style={{ flex: v }} />)}</span>;
}
