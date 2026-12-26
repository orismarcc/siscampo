import { ChevronRight } from 'lucide-react';
import { iniciais } from '@/lib/colaboradores';
import { whatsAppUrl } from '@/lib/phone';
import { realcar, situacao, type Produtor } from '@/lib/produtores';

export const Tag = ({ tom, children }: { tom: string; children: React.ReactNode }) => <span className="pro-tag" style={{ '--tom': `var(--tom-${tom})` } as React.CSSProperties}><span className="pro-ponto" aria-hidden />{children}</span>;

/** Um produtor: quem é, em que pé está e o que dá para fazer sem abrir a ficha. */
export function Cartao({ p, i, busca, abrir, pedir }: { p: Produtor; i: number; busca: string; abrir: (id: string, de: HTMLElement) => void; pedir: (id: string) => void }) {
  const s = situacao(p), [antes, achado, depois] = realcar(p.nome, busca);
  return (
    <li className="pro-cartao vivo-entra" style={{ '--i': i } as React.CSSProperties}>
      <button type="button" className="flex w-full items-start gap-3 p-3.5 text-left" onClick={(e) => abrir(p.id, e.currentTarget)}>
        <span className="pro-ini" aria-hidden>{iniciais(p.nome)}</span>
        <span className="min-w-0 flex-1">
          <strong className="block break-words text-[17px] leading-tight">{antes}{achado && <mark>{achado}</mark>}{depois}</strong>
          <span className="mb-2 mt-0.5 block break-words text-[15px] leading-snug text-foreground/75">{[p.lugar, p.gleba, p.localidade].filter(Boolean).join(', ') || 'Sem assentamento'}</span>
          <Tag tom={s.tom}>{s.texto}</Tag>
        </span>
      </button>
      <div className="pro-pe">
        {p.telefone ? <a href={whatsAppUrl(p.telefone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${p.nome}`}>WhatsApp</a> : <span className="!font-normal text-foreground/70">Sem telefone</span>}
        <button type="button" onClick={() => pedir(p.id)} aria-label={`Novo pedido para ${p.nome}`}>Novo pedido</button>
        <button type="button" className="pro-ver" onClick={(e) => abrir(p.id, e.currentTarget)} aria-label={`Ver ficha de ${p.nome}`}>Ver ficha<ChevronRight aria-hidden className="vivo-gesto gesto-anda h-[18px] w-[18px]" /></button>
      </div>
    </li>
  );
}
