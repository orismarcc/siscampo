import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Casas, NumeroVivo, semMovimento, useVisto } from '@/components/vivo';
import { MEDIDAS, comUnidade, diferenca, inteiro, quantia, tom, umaCasa, type ItemDaLista, type Medida } from '@/lib/analises';
import { MESES } from '@/lib/painel';
import { cn } from '@/lib/utils';

/** Quem tocou, para a janela crescer a partir dali. */
export type Toque = (de: HTMLElement) => void;

function useCresceu() {
  const [c, setC] = useState(false), visto = useVisto();
  useEffect(() => { const t = requestAnimationFrame(() => setC(true)); return () => cancelAnimationFrame(t); }, []);
  return c && visto;
}

/** O total, o do ano anterior e a diferença, cada um no seu quadro. `antes` nulo: só o total. */
export function Comparacao({ total, antes, ano, medida }: { total: number; antes: number | null; ano: number; medida: Medida }) {
  const d = antes === null ? null : diferenca(total, antes), Seta = d?.sentido === -1 ? TrendingDown : TrendingUp;
  const casa = (rotulo: string, valor: ReactNode, forte?: boolean) => <div className="px-4 py-3"><p className="text-sm text-foreground/75">{rotulo}</p><p className={cn('mt-0.5 font-bold tracking-tight', forte ? 'text-[30px] leading-[37px] text-primary' : 'text-[22px] leading-[37px]')}>{valor}</p></div>;
  return (
    <Casas>
      {casa(`${MEDIDAS[medida].nome} em ${ano}`, <NumeroVivo texto={comUnidade(total, medida)} />, true)}
      {antes !== null && casa(`Em ${ano - 1}${ano === new Date().getFullYear() ? ', até esta data' : ''}`, <NumeroVivo texto={comUnidade(antes, medida)} />)}
      {antes !== null && casa('Diferença', d ? <span className="flex items-center gap-2">{d.sentido !== 0 && <Seta aria-hidden className="an-seta h-6 w-6 shrink-0 text-primary" key={d.texto} />}{d.texto}</span> : 'Sem comparação')}
    </Casas>
  );
}

/** Linhas marcadas com data-k deslizam da posição antiga até a nova quando a ordem muda. */
export function useDesliza<T extends HTMLElement>(ordem: string) {
  const caixa = useRef<T>(null), antes = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const agora = new Map<string, number>();
    el.querySelectorAll<HTMLElement>('[data-k]').forEach((l) => {
      const k = l.dataset.k!, y = l.offsetTop, de = antes.current.get(k);
      agora.set(k, y);
      if (de !== undefined && de !== y && Math.abs(de - y) < 700 && l.animate && !semMovimento()) l.animate([{ transform: `translateY(${de - y}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    antes.current = agora;
  }, [ordem]);
  return caixa;
}

/** Qual cor é de qual ano. */
const Legenda = ({ ano, hoje, children }: { ano: number; hoje?: boolean; children?: ReactNode }) => (
  <p className="an-legenda"><span><i aria-hidden />{ano}</span><span><i aria-hidden className={hoje ? 'a barra' : 'a'} />{ano - 1}{hoje && ano === new Date().getFullYear() ? ', até esta mesma data' : ''}</span>{children}</p>
);

/** Os doze meses, com a coluna do ano anterior atrás e o número dele embaixo. Sem `tocar`, é só leitura. */
export function Colunas({ valores, antes, ano, medida = 'n', alt = 200, tocar }: { valores: number[]; antes: number[] | null; ano: number; medida?: Medida; alt?: number; tocar?: (mes: number, de: HTMLElement) => void }) {
  const cresceu = useCresceu(), maior = Math.max(1, ...valores, ...(antes ?? [])), top = Math.max(...valores), hoje = new Date();
  const mil = maior > 999, curto = (v: number) => (mil ? umaCasa(v / 1000) : quantia(v, medida === 'n' ? 'n' : v < 10 ? medida : 'n'));
  return (
    <>
      <div className="an-cols mt-4" style={{ '--alt': `${alt}px` } as CSSProperties} role={tocar ? undefined : 'img'} aria-label={tocar ? undefined : valores.map((v, m) => `${MESES[m]}: ${comUnidade(v, medida)}`).join(', ')}>
        {valores.map((v, m) => {
          const futuro = ano === hoje.getFullYear() && m > hoje.getMonth() && !v;
          const dentro = <>
            <span className="v" aria-hidden>{v ? curto(v) : ''}</span>
            <span className="p" aria-hidden>
              {antes && <span className="a" data-zero={!antes[m]} style={{ height: cresceu ? (antes[m] / maior) * alt : 0, '--i': m } as CSSProperties} />}
              <span className="b" data-zero={!v} style={{ height: cresceu ? (v / maior) * alt : 0, '--i': m } as CSSProperties} />
            </span>
            <span className="mes" aria-hidden>{MESES[m].slice(0, 3)}</span>
            {antes && <span className="antes" aria-hidden>{curto(antes[m])}</span>}
          </>;
          const classe = cn(v > 0 && v === top && 'maior');
          return tocar
            ? <button key={m} type="button" disabled={futuro} className={classe} onClick={(e) => tocar(m, e.currentTarget)} aria-label={`${MESES[m]}: ${comUnidade(v, medida)}${antes ? `, em ${ano - 1} foram ${comUnidade(antes[m], medida)}` : ''}. Ver detalhes`}>{dentro}</button>
            : <div key={m} className={classe}>{dentro}</div>;
        })}
      </div>
      {antes ? <Legenda ano={ano}>{mil && <span>Valores em mil</span>}</Legenda> : mil && <p className="an-legenda">Valores em mil</p>}
    </>
  );
}

/** Do maior para o menor, com o ano anterior na barra fina de baixo. Lista longa mostra o começo e um botão. */
export function ListaDeBarras({ itens, medida = 'n', ano, larga, quantos = 8, tocar }: { itens: ItemDaLista[]; medida?: Medida; ano: number; larga?: boolean; quantos?: number; tocar: (id: string, de: HTMLElement) => void }) {
  const [tudo, setTudo] = useState(false);
  const cresceu = useCresceu(), maior = Math.max(1, ...itens.flatMap((x) => [x.valor, x.antes ?? 0]));
  // Sobrando um ou dois, mostra todos: o botão ocuparia o lugar deles.
  const vistos = tudo || itens.length <= quantos + 2 ? itens : itens.slice(0, quantos), temAntes = itens.some((x) => x.antes !== null);
  const caixa = useDesliza<HTMLUListElement>(vistos.map((x) => x.id).join());
  return (
    <>
      <ul ref={caixa} className={cn('an-lista relative', larga && 'an-larga')}>
        {vistos.map((x, i) => (
          <li key={x.id} data-k={x.id} className="an-surge">
            <button type="button" onClick={(e) => tocar(x.id, e.currentTarget)} aria-label={`${x.nome}: ${comUnidade(x.valor, medida)}${x.antes !== null ? `, em ${ano - 1} foram ${comUnidade(x.antes, medida)}` : ''}. Ver detalhes`}>
              <span className="min-w-0 break-words">{x.nome}</span>
              <span className="valor whitespace-nowrap font-bold tabular-nums">{comUnidade(x.valor, medida)}{x.antes !== null && <span className="text-sm font-normal text-foreground/70"> antes {quantia(x.antes, medida)}</span>}</span>
              <span className="trilho">
                <span className="b" style={{ width: cresceu ? `${(x.valor / maior) * 100}%` : 0, '--i': i } as CSSProperties} />
                {x.antes !== null && <span className="a" style={{ width: cresceu ? `${(x.antes / maior) * 100}%` : 0, '--i': i } as CSSProperties} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {vistos.length < itens.length && <button type="button" onClick={() => setTudo(true)} className="vivo-tecla mt-3 min-h-11 rounded-xl border-[1.5px] px-4 font-semibold">Ver todos os {itens.length}</button>}
      {temAntes && <Legenda ano={ano} hoje />}
    </>
  );
}

/** Barra fina embaixo do nome de quem fez. */
export function BarraFina({ parte }: { parte: number }) {
  const cresceu = useCresceu();
  return <span className="an-pessoa block" aria-hidden><i style={{ width: cresceu ? `${parte * 100}%` : 0 }} /></span>;
}

export interface LinhaDoQuadro { id: string; nome: string; meses: number[]; total: number }
/** Lugares nas linhas, meses nas colunas: quanto mais escuro, mais serviço. */
export function Quadro({ linhas, medida, tocar }: { linhas: LinhaDoQuadro[]; medida: Medida; tocar: (alvo: { lugar?: string; mes?: number }, de: HTMLElement) => void }) {
  const [tudo, setTudo] = useState(false);
  const maior = Math.max(1, ...linhas.flatMap((l) => l.meses)), vistas = tudo || linhas.length <= 14 ? linhas : linhas.slice(0, 12);
  const curto = (v: number) => (v > 9999 ? `${inteiro(v / 1000)}mil` : v > 999 ? `${umaCasa(v / 1000)}k`.replace(',0k', 'k') : inteiro(v));
  return (
    <>
      <div className="an-quadro">
        <span className="topo" aria-hidden />
        {MESES.map((m, i) => <button key={m} type="button" className="topo" onClick={(e) => tocar({ mes: i }, e.currentTarget)} aria-label={`Ver ${m}`}><span className="sm:hidden">{m[0].toUpperCase()}</span><span className="hidden sm:inline">{m.slice(0, 3)}</span></button>)}
        <span className="topo">Total</span>
        {vistas.map((l, r) => [
          <button key={l.id} type="button" className="lugar" onClick={(e) => tocar({ lugar: l.id }, e.currentTarget)}>{l.nome}</button>,
          ...l.meses.map((v, m) => (
            <button key={`${l.id}/${m}`} type="button" onClick={(e) => tocar({ lugar: l.id, mes: m }, e.currentTarget)} style={{ '--i': m + Math.min(r, 12) } as CSSProperties}
              className={v ? cn('cel', `an-t${tom(v, maior)}`, v >= 99.5 && 'grande') : 'vazio'} aria-label={`${l.nome}, ${MESES[m]}: ${v ? comUnidade(v, medida) : 'nenhum'}`}>{v ? curto(v) : ''}</button>
          )),
          <span key={`${l.id}/t`} className="font-bold">{curto(l.total)}</span>,
        ])}
      </div>
      {vistas.length < linhas.length && <button type="button" onClick={() => setTudo(true)} className="vivo-tecla mt-3 min-h-11 rounded-xl border-[1.5px] px-4 font-semibold">Ver os {linhas.length} lugares</button>}
      <p className="an-tons mt-3 flex flex-wrap items-center gap-1 text-sm text-foreground/70">Menos {[0, 1, 2, 3, 4].map((i) => <i key={i} className={`an-t${i}`} />)} mais
        <span className="ml-3 flex items-center gap-1.5"><span className="h-3.5 w-6 rounded-[3px] border-[1.5px] border-dashed border-foreground/50" />{medida === 'n' ? 'ninguém foi' : `sem ${MEDIDAS[medida].nome.toLowerCase()}`}</span></p>
    </>
  );
}
