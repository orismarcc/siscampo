import { useState, type CSSProperties } from 'react';
import { ChevronRight } from 'lucide-react';
import { inteiro } from '@/lib/analises';
import { ehEntrega, figura, fotoDeExemplo, type Servico } from '@/lib/servicos';
import { cn } from '@/lib/utils';
import { Desenho } from './Desenho';

export const esperando = (n: number) => `${inteiro(n)} esperando`;
export const feitos = (s: Servico) => (ehEntrega(s) ? (s.feitos === 1 ? 'entregue' : 'entregues') : s.feitos === 1 ? 'finalizado' : 'finalizados');

/** Liga e desliga o serviço para pedidos novos. */
export const Chave = ({ s, ligar }: { s: Servico; ligar: (s: Servico) => void }) => (
  <button type="button" role="switch" aria-checked={s.ligado} aria-label={`${s.nome}: aparecer em pedidos novos`} className="srv-chave" onClick={() => ligar(s)}><i aria-hidden /></button>
);

/** A foto colocada pela equipe; sem ela, a de exemplo; se nenhuma abrir, o desenho. */
export function Cena({ s, foto, className }: { s: Pick<Servico, 'nome' | 'grupo' | 'maquina'>; foto?: string; className?: string }) {
  const [quebrou, setQuebrou] = useState<string[]>([]), qual = figura(s), mostra = [foto, fotoDeExemplo(qual)].find((x) => x && !quebrou.includes(x));
  return <span data-foto={!!mostra} className={cn('srv-cena', className)}>{mostra ? <img src={mostra} key={mostra} alt={mostra === foto ? `Foto: ${s.nome}` : ''} loading="lazy" decoding="async" onError={() => setQuebrou((q) => [...q, mostra])} /> : <Desenho qual={qual} />}</span>;
}

export function Cartao({ s, i, foto, abrir, ligar }: { s: Servico; i: number; foto?: string; abrir: (s: Servico, de: HTMLElement) => void; ligar: (s: Servico) => void }) {
  return (
    <li className="srv-vaga vivo-entra" data-ligado={s.ligado} style={{ '--i': i } as CSSProperties}>
      <button type="button" className="srv-abrir" onClick={(e) => abrir(s, e.currentTarget)}>
        <Cena s={s} foto={foto} />
        <span className="srv-texto">
          <strong className="text-balance break-words text-[17px] leading-tight sm:text-lg">{s.nome}</strong>
          <span className="text-[15px] text-foreground/75">{s.feitos ? <><b className="text-lg tabular-nums leading-none text-foreground">{inteiro(s.feitos)}</b> {feitos(s)} no ano</> : 'Nenhum no ano'}</span>
          {s.esperando > 0 && <span className="srv-selo">{esperando(s.esperando)}</span>}
          <span className="srv-ver">Ver detalhes<ChevronRight aria-hidden className="h-5 w-5" /></span>
        </span>
      </button>
      <Chave s={s} ligar={ligar} />
    </li>
  );
}
