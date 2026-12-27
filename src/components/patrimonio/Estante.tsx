import type { CSSProperties } from 'react';
import { ChevronRight } from 'lucide-react';
import { Composicao, Destaque, DestaqueLinha, DestaqueNumero } from '@/components/vivo';
import { dinheiro } from '@/lib/dams';
import { bens, partesDoValor, preco, tipos, type Cartao, type Estante } from '@/lib/patrimonio';
import { Foto, Ver } from './Pecas';

/** Quanto valem os bens, por tipo. Os que tiveram baixa ficam fora. */
export function ValorDosBens({ d, semValor }: { d: Estante; semValor: () => void }) {
  const partes = partesDoValor(d.tipos), r = d.resumo;
  return (
    <Destaque valor={r.valor}>
      <h2 className="text-lg font-bold">Valor dos bens</h2>
      <div className="pat-topo">
        <div><DestaqueNumero texto={dinheiro(r.valor)} className="!text-[clamp(27px,8vw,44px)]" /><p className="text-[15px]">na compra, em {bens(r.n)}</p><Composicao partes={partes} />
          {r.sem_valor > 0 && <button type="button" className="pat-ver" onClick={semValor}>{r.sem_valor === 1 ? 'Ver o bem sem valor' : `Ver os ${r.sem_valor} sem valor`}<ChevronRight aria-hidden className="h-5 w-5" /></button>}</div>
        <dl>{partes.map((p) => <DestaqueLinha key={p.nome} nome={p.nome} cor={p.cor}>{dinheiro(p.valor)}</DestaqueLinha>)}{r.com_atual > 0 && <DestaqueLinha nome={r.com_atual === r.n ? 'Valor atual' : `Valor atual (de ${bens(r.com_atual)})`}>{dinheiro(r.atual)}</DestaqueLinha>}</dl>
      </div>
    </Destaque>
  );
}

export function Abas({ d, tipo, mudar }: { d: Estante; tipo: string; mudar: (t: string) => void }) {
  const nomes = [...new Set([...d.tipos.map((t) => t.nome), ...Object.keys(d.abas), ...(tipo ? [tipo] : [])])], total = Object.values(d.abas).reduce((s, n) => s + n, 0);
  return <div className="pat-abas" role="group" aria-label="Tipo de bem"><button type="button" aria-pressed={!tipo} onClick={() => mudar('')}>Todos<b>{total}</b></button>{nomes.map((t) => <button key={t} type="button" aria-pressed={tipo === t} onClick={() => mudar(tipo === t ? '' : t)}>{tipos(t)}<b>{d.abas[t] ?? 0}</b></button>)}</div>;
}

export function CartaoDoBem({ c, i, abrir }: { c: Cartao; i: number; abrir: (de: HTMLElement) => void }) {
  return (
    <li className="vivo-entra" style={{ '--i': i } as CSSProperties}><button type="button" className="pat-c" onClick={(e) => abrir(e.currentTarget)}>
      <Foto src={c.foto} nome={c.nome} />{c.n > 1 && <span className="pat-qt">{c.n} unidades</span>}
      <span className="pat-tx"><h3>{c.nome}</h3><span className="text-[15px] text-foreground/75">{preco(c)}</span>
        {c.sem_lugar > 0 && <span className="pat-selo">{c.n === 1 ? 'Sem lugar' : `${c.sem_lugar} sem lugar`}</span>}
        {c.atencao > 0 && <span className="pat-selo">{c.n === 1 ? 'Mau estado' : `${c.atencao} em mau estado`}</span>}
        <Ver>{c.n > 1 ? `Ver as ${c.n}` : 'Ver ficha'}</Ver></span>
    </button></li>
  );
}
