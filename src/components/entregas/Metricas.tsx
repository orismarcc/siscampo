import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowUpDown, ChevronRight, Layers, MapPin, Package, PieChart, TrendingDown, Trophy, Users } from 'lucide-react';
import { Bloco, NumeroVivo } from '@/components/vivo';
import { useDesliza } from '@/components/analises/Graficos';
import { inteiro } from '@/lib/analises';
import { dataCurta, diasDesde } from '@/lib/dams';
import { cemBolinhas, chegouDepois, comNome, degraus, faixas, gente, muitoParaPoucos, oQue, porcento, quantos, sobras, type DentroDoLote, type Lote, type PainelEntregas } from '@/lib/entregas';

export type Ir = (filtros: Record<string, string>) => void;
const k = (n: number) => ({ '--k': n }) as CSSProperties;
const Link = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button type="button" className="ent-link" onClick={onClick}>{children}<ChevronRight aria-hidden className="h-5 w-5" /></button>;
const Grande = ({ n, children }: { n: string; children: ReactNode }) => <p className="flex flex-wrap items-baseline gap-x-2.5"><NumeroVivo texto={n} className="text-[40px] font-extrabold tracking-tight text-primary" /><span>{children}</span></p>;

/** Nome, barra e valor. `parte` vai de 0 a 1. */
function Barra({ nome, parte, valor, ambar, i, diz, tocar }: { nome: string; parte: number; valor: string; ambar?: boolean; i: number; diz?: string; tocar?: () => void }) {
  const dentro = <><span className="min-w-0 break-words leading-tight">{nome}</span><span className="ent-trilho" aria-hidden><i data-tom={ambar ? 'ambar' : undefined} style={{ ...k(Math.min(i, 12)), width: `${Math.max(0, Math.min(1, parte)) * 100}%` }} /></span><b>{valor}</b></>;
  return tocar ? <button type="button" className="ent-barra" title={diz} aria-label={`${diz ?? `${nome}: ${valor}`}. Ver as entregas`} onClick={tocar}>{dentro}</button> : <div className="ent-barra" title={diz}>{dentro}</div>;
}
function Colunas({ itens }: { itens: { nome: string; n: number }[] }) {
  const maior = Math.max(1, ...itens.map((x) => x.n));
  return <div className="ent-cols">{itens.map((x, i) => <div key={x.nome} data-maior={x.n === maior}><b className="text-lg tabular-nums">{inteiro(x.n)}</b><i aria-hidden style={{ ...k(i), height: (x.n / maior) * 125 }} />{x.nome}</div>)}</div>;
}
/** Mostra o começo da lista e um botão para o resto. */
function useParte<T>(l: T[], quantosVer: number): [T[], ReactNode] {
  const [tudo, setTudo] = useState(false), corta = !tudo && l.length > quantosVer + 2;
  return [corta ? l.slice(0, quantosVer) : l, corta ? <Link onClick={() => setTudo(true)}>Ver os {inteiro(l.length)}</Link> : null];
}

// ─── Todos os lotes ─────────────────────────────────────────────────────────

export function Alcance({ d, ano, ir }: { d: PainelEntregas; ano: number | null; ir: Ir }) {
  const nav = useNavigate(), { todos, entrega, servico } = d.alcance, nada = Math.max(0, todos - entrega - servico), bolas = cemBolinhas([entrega, servico, nada]), quando = ano ? ` em ${ano}` : '';
  const cores = ['var(--ent-forte)', 'var(--ent-claro)', 'var(--ent-ambar)'], pontos = bolas.flatMap((n, c) => Array<string>(n).fill(cores[c]));
  const linhas: [string, number, (() => void) | null][] = [[`Receberam entrega${quando}`, entrega, () => ir({ aba: 'lista', situacao: 'entregue', ...(ano ? { ano: String(ano) } : {}) })], ['Só tiveram serviço finalizado', servico, null], [ano ? `Não tiveram nada${quando}` : 'Ainda não tiveram nada', nada, ano ? null : () => nav('/producers?so=nunca')]];
  return (
    <Bloco icone={Users} titulo="A quem as entregas já chegaram" className="sete" pulso={String(ano)}>
      <Grande n={inteiro(entrega)}>de {gente(todos, 'produtor recebeu', 'produtores receberam')} algo{quando}</Grande>
      <div key={String(ano)} className="ent-pessoas" role="img" aria-label={`De cada 100 produtores, ${bolas[0]} receberam entrega, ${bolas[1]} só tiveram serviço e ${bolas[2]} não tiveram nada`}>{pontos.map((c, i) => <i key={i} style={{ ...k(i), background: c }} />)}</div>
      <p className="mb-1.5 text-[15px] text-foreground/75">Cada bolinha vale 1 de cada 100 produtores</p>
      {linhas.map(([nome, n, tocar], i) => {
        const dentro = <><span aria-hidden className="ent-ponto" style={{ background: cores[i] }} /><span className="min-w-0">{nome}</span><b>{inteiro(n)}</b>{tocar && n > 0 && <span className="ent-ver inline-flex items-center whitespace-nowrap font-bold text-primary">Ver<ChevronRight aria-hidden className="h-5 w-5" /></span>}</>;
        return tocar && n > 0 ? <button key={nome} type="button" className="ent-ln" onClick={tocar}>{dentro}</button> : <p key={nome} className="ent-ln">{dentro}</p>;
      })}
    </Bloco>
  );
}

export function VezesQueRecebeu({ d, ano, ir }: { d: PainelEntregas; ano: number | null; ir: Ir }) {
  const mais = d.vezes.filter((v) => v.lotes > 1).reduce((s, v) => s + v.pessoas, 0), sem = d.alcance.todos - d.alcance.entrega, muitos = d.vezes.filter((v) => v.lotes > 4);
  const itens = [...d.vezes.filter((v) => v.lotes <= 4).map((v) => ({ nome: v.lotes === 1 ? '1 lote' : `${v.lotes} lotes`, n: v.pessoas })), ...(muitos.length ? [{ nome: '5 ou mais', n: muitos.reduce((s, v) => s + v.pessoas, 0) }] : [])];
  return (
    <Bloco icone={Layers} titulo="Quantos lotes cada pessoa recebeu" legenda={`De ${gente(d.alcance.entrega, 'pessoa atendida', 'pessoas atendidas')}`} className="cinco" pulso={String(ano)}>
      {itens.length ? <Colunas itens={itens} /> : <p>Nenhuma entrega feita{ano ? ` em ${ano}` : ''}.</p>}
      {mais > 0 && <><p className="ent-nota"><b>{gente(mais)}</b> {mais === 1 ? 'recebeu' : 'receberam'} mais de uma vez, enquanto {inteiro(sem)} não {sem === 1 ? 'recebeu' : 'receberam'} nenhuma entrega{ano ? ` em ${ano}` : ''}.</p>
        <Link onClick={() => ir({ aba: 'lista', so: 'repetiram', ...(ano ? { ano: String(ano) } : {}) })}>{mais === 1 ? 'Ver quem é' : `Ver as ${inteiro(mais)} pessoas`}</Link></>}
    </Bloco>
  );
}

/** Só aparece o que tem algo para resolver. Vale para tudo, sem olhar o ano. */
export function Atencao({ d, ir }: { d: PainelEntregas; ir: Ir }) {
  const dias = diasDesde(d.mais_antiga), resto = sobras(d.lotes), datas = d.lotes.filter(chegouDepois).length;
  const casas: [number, string, string, Record<string, string>][] = [
    [d.faltam, `${d.faltam === 1 ? 'entrega para fazer' : 'entregas para fazer'}${dias && dias > 0 ? `, a mais antiga marcada há ${dias === 1 ? '1 dia' : `${inteiro(dias)} dias`}` : ''}`, 'Ver quem falta', { aba: 'lista', situacao: 'falta' }],
    [resto?.valor ?? 0, resto?.texto ?? '', 'Ver as sobras', { so: 'sobras' }],
    [d.sem_termo, d.sem_termo === 1 ? 'entrega feita sem termo anexado' : 'entregas feitas sem termo anexado', 'Ver entregas', { aba: 'lista', so: 'sem_termo' }],
    [datas, datas === 1 ? 'lote com entrega antes da data de chegada' : 'lotes com entrega antes da data de chegada', 'Conferir datas', { so: 'datas' }],
  ];
  const vistas = casas.filter(([n]) => n > 0);
  if (!vistas.length) return null;
  return (
    <Bloco icone={AlertTriangle} titulo="Precisa de atenção" legenda="De todos os lotes, até hoje" className="larga">
      <div className="ent-atencao grid grid-cols-2 items-start gap-x-5 gap-y-4 lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">{vistas.map(([n, texto, link, para]) => (
        <button key={link} type="button" className="border-l-[3px] border-[color:var(--ent-ambar)] pl-3.5 text-left" onClick={() => ir(para)}><strong><NumeroVivo texto={quantos(n)} /></strong><span className="block leading-snug">{texto}</span><span className="ent-link">{link}<ChevronRight aria-hidden className="h-5 w-5" /></span></button>))}</div>
    </Bloco>
  );
}

export function AlcancePorLugar({ d, ano, ir }: { d: PainelEntregas; ano: number | null; ir: Ir }) {
  const [maior, setMaior] = useState(false), t = (l: { todos: number; receberam: number }) => l.receberam / (l.todos || 1);
  const ordem = useMemo(() => [...d.lugares].sort((a, b) => (t(a) - t(b)) * (maior ? -1 : 1) || b.todos - a.todos || a.nome.localeCompare(b.nome, 'pt-BR')), [d.lugares, maior]);
  const [vistos, mais] = useParte(ordem, 8), caixa = useDesliza<HTMLUListElement>(vistos.map((x) => x.id).join());
  if (!d.lugares.length) return null;
  return (
    <Bloco icone={MapPin} titulo="Alcance por assentamento" legenda={`Produtores que receberam${ano ? ` em ${ano}` : ''}, do total cadastrado`} pulso={String(maior)}>
      <button type="button" className="vivo-tecla mb-2 inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] bg-card px-3.5 font-semibold" onClick={() => setMaior((x) => !x)}><ArrowUpDown aria-hidden className="h-4 w-4" />{maior ? 'Ver menor alcance primeiro' : 'Ver maior alcance primeiro'}</button>
      <ul ref={caixa} className="relative">{vistos.map((l, i) => <li key={l.id} data-k={l.id}><Barra nome={l.nome} parte={t(l)} valor={`${inteiro(l.receberam)} de ${inteiro(l.todos)}`} ambar={t(l) < 0.2} i={i} diz={`${l.nome}: ${porcento(l.receberam, l.todos)}% dos produtores receberam`} tocar={l.receberam ? () => ir({ aba: 'lista', situacao: 'entregue', assentamento: l.id, ...(ano ? { ano: String(ano) } : {}) }) : undefined} /></li>)}</ul>
      {mais}
      <p className="mt-1.5 text-[15px] text-foreground/75">Em amarelo, menos de 20% receberam.</p>
    </Bloco>
  );
}

/** Lotes de até cinco pessoas ficam de fora: ali os cinco são todo mundo. */
export function CincoMaiores({ d, abrir }: { d: PainelEntregas; abrir: (id: string) => void }) {
  const l = d.lotes.filter((x) => x.receberam > 5 && x.entregue > 0).map((x) => ({ ...x, p: x.cinco / x.entregue })).sort((a, b) => b.p - a.p), [vistos, mais] = useParte(l, 8);
  if (!l.length) return null;
  const topo = l[0], fim = l[l.length - 1];
  return (
    <Bloco icone={Trophy} titulo="Os 5 que mais receberam em cada lote" legenda="Quanto do lote ficou com 5 pessoas">
      {vistos.map((x, i) => <Barra key={x.id} nome={x.nome} parte={x.p} valor={`${porcento(x.cinco, x.entregue)}%`} ambar={x.p > 0.5} i={i} diz={`5 pessoas ficaram com ${porcento(x.cinco, x.entregue)}% de ${x.nome}`} tocar={() => abrir(x.id)} />)}
      {mais}
      {l.length > 1 && <p className="ent-nota">{fim.nome} foi o mais dividido.{topo.p > 0.5 && ` Em ${topo.nome}, 5 pessoas ficaram com mais da metade.`}</p>}
    </Bloco>
  );
}

export function PorTipo({ d, ano }: { d: PainelEntregas; ano: number | null }) {
  const maior = Math.max(1, ...d.tipos.map((t) => t.n)), [vistos, mais] = useParte(d.tipos, 8);
  if (!d.tipos.length) return null;
  return <Bloco icone={Package} titulo="Entregas por tipo" legenda={ano ? `Feitas em ${ano}` : 'Desde o começo'} pulso={String(ano)} className="larga">{vistos.map((t, i) => <Barra key={t.id} nome={t.nome ?? 'Sem tipo'} parte={t.n / maior} valor={inteiro(t.n)} i={i} />)}{mais}</Bloco>;
}

// ─── Um lote ────────────────────────────────────────────────────────────────

const dia = (d: string) => dataCurta(d, false);
/** O estoque descendo a cada dia de entrega. Tocar num dia conta o que saiu nele. */
export function SaidaDoLote({ l, dias }: { l: Lote; dias: DentroDoLote['dias'] }) {
  const caixa = useRef<HTMLDivElement>(null), [W, setW] = useState(720), [aberto, setAberto] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = caixa.current; if (!el) return;
    const medir = () => { if (el.clientWidth) setW(el.clientWidth); }; medir();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(medir); o.observe(el); return () => o.disconnect();
  }, []);
  const { passos, maior } = useMemo(() => degraus(l.inicial, dias), [l.inicial, dias]);
  if (!maior) return null;
  const foco = passos.find((p) => p.dia === aberto) ?? maior, frase = `${dataCurta(foco.dia)}: ${foco.saiu < 2 ? 'saiu' : 'saíram'} ${comNome(foco.saiu, l.unidade, l.tipo)} para ${gente(foco.n)}, ${foco.resta < 2 ? 'restou' : 'restaram'} ${quantos(foco.resta)}.`;
  const H = W < 600 ? 220 : 250, t = (d: string) => Date.parse(d) / 864e5, de = t(passos[0].dia), ate = t(passos[passos.length - 1].dia), E = 14 + quantos(l.inicial).length * 8, larg = W - E - 26;
  const x = (d: string) => E + ((t(d) - de) / (ate - de || 1)) * larg, y = (v: number) => 14 + (1 - Math.max(0, v) / l.inicial) * (H - 46);
  let traco = `M${x(passos[0].dia)},${y(l.inicial)}`; passos.forEach((p) => { traco += `H${x(p.dia)}V${y(p.resta)}`; });
  // As datas de baixo: a primeira, a última e a do maior dia, sem encostar uma na outra.
  const datas = [...new Set([passos[0].dia, passos[passos.length - 1].dia, maior.dia])].filter((d, i, a) => i < 2 || a.slice(0, 2).every((o) => Math.abs(x(o) - x(d)) > 56));
  return (
    <Bloco icone={TrendingDown} titulo="Como o lote foi saindo" legenda={`${gente(passos.length, 'dia', 'dias')} de entrega`} className="larga">
      <Grande n={quantos(l.entregue)}>de {comNome(l.inicial, l.unidade, l.tipo)} já {l.entregue < 2 ? 'saiu' : 'saíram'}</Grande>
      {passos.length > 1 && <div ref={caixa} className="mt-3">
        <p className="mb-1 text-[15px] text-foreground/75">O que restava a cada dia. Toque em um ponto para ver.</p>
        <svg viewBox={`0 0 ${W} ${H}`} height={H} className="ent-graf" role="group" aria-label={`O estoque foi de ${quantos(l.inicial)} para ${quantos(passos[passos.length - 1].resta)} entre ${dia(passos[0].dia)} e ${dia(passos[passos.length - 1].dia)}`}>
          {[l.inicial, l.inicial / 2, 0].map((v) => <g key={v}><line x1={E} x2={W - 26} y1={y(v)} y2={y(v)} stroke="hsl(var(--border))" /><text x={E - 7} y={y(v) + 5} textAnchor="end">{quantos(v)}</text></g>)}
          <path className="area" d={`${traco}V${y(0)}H${x(passos[0].dia)}Z`} fill="hsl(var(--primary) / .09)" />
          <path className="traco" pathLength={1} d={traco} fill="none" stroke="hsl(var(--primary))" strokeWidth={2.5} />
          <g className="pico"><circle className="pulsa" cx={x(maior.dia)} cy={y(maior.resta)} r={6} fill="#e0a526" /></g>
          {passos.map((p) => { const eu = p === foco; return <circle key={p.dia} className="pico" cx={x(p.dia)} cy={y(p.resta)} r={eu ? 7 : 4.5} fill={eu ? '#e0a526' : 'hsl(var(--primary))'} stroke="hsl(var(--card))" strokeWidth={2} />; })}
          {passos.map((p, i) => { const a = i ? (x(passos[i - 1].dia) + x(p.dia)) / 2 : x(p.dia) - 14, b = i < passos.length - 1 ? (x(p.dia) + x(passos[i + 1].dia)) / 2 : x(p.dia) + 14; return <rect key={p.dia} className="alvo" tabIndex={0} role="button" aria-label={`${dia(p.dia)}: saiu ${quantos(p.saiu)}, restou ${quantos(p.resta)}`} x={a} y={0} width={Math.max(6, b - a)} height={H - 28} fill="transparent" onPointerEnter={() => setAberto(p.dia)} onClick={() => setAberto(p.dia)} onFocus={() => setAberto(p.dia)} />; })}
          {datas.map((d) => <text key={d} x={x(d)} y={H - 6} textAnchor="middle">{dia(d)}</text>)}
        </svg>
      </div>}
      <p className="ent-nota" aria-live="polite">{foco === maior && passos.length > 1 && <b>Dia em que mais saiu. </b>}{frase}</p>
    </Bloco>
  );
}

export function DivisaoDoLote({ l, ver }: { l: Lote; ver: () => void }) {
  if (l.receberam <= 5 || l.entregue <= 0) return null;
  const p = porcento(5, l.receberam), q = porcento(l.cinco, l.entregue), resto = l.receberam - 5;
  const fatia = (n: number, claro: string) => <div className="ent-fatia" aria-hidden><i style={{ width: `${n}%`, background: 'var(--ent-ambar)' }} /><i style={{ ...k(4), width: `${100 - n}%`, background: claro }} /></div>;
  return (
    <Bloco icone={PieChart} titulo="Como foi dividido" legenda="Quanto ficou com quem mais recebeu">
      <p className="mb-1.5 flex justify-between gap-3"><span>5 pessoas</span><b>{p}% das pessoas</b></p>{fatia(p, 'var(--ent-trilho)')}
      <p className="mb-1.5 mt-4 flex justify-between gap-3"><span>ficaram com</span><b>{q}% do que foi entregue</b></p>{fatia(q, 'var(--ent-claro)')}
      <p className="ent-nota">{resto === 1 ? 'A outra pessoa ficou com' : `As outras ${inteiro(resto)} pessoas dividiram`} {comNome(l.entregue - l.cinco, l.unidade, l.tipo)}.</p>
      <Link onClick={ver}>Ver quem mais recebeu</Link>
    </Bloco>
  );
}

export function QuantoCadaUm({ l, d }: { l: Lote; d: DentroDoLote }) {
  const f = faixas(d.pessoas);
  if (f.length < 2) return null;
  const topo = [...f].sort((a, b) => b.pessoas - a.pessoas)[0];
  return <Bloco icone={Users} titulo="Quanto cada pessoa levou" legenda={`O mais comum: ${topo.nome} ${oQue(l.unidade, l.tipo)}`}><Colunas itens={f.map((x) => ({ nome: x.nome, n: x.pessoas }))} /><p className="mt-3 text-[15px] text-foreground/75">O número em cima é quantas pessoas; embaixo, quanto levaram.</p></Bloco>;
}

export function ParaOndeFoi({ l, d, ver }: { l: Lote; d: DentroDoLote; ver: (lugar: string) => void }) {
  const muito = muitoParaPoucos(d.lugares), maior = Math.max(1, ...d.lugares.map((x) => x.q)), [vistos, mais] = useParte(d.lugares, 6);
  if (!d.lugares.length) return null;
  return (
    <Bloco icone={MapPin} titulo="Para onde foi" legenda={`${gente(d.lugares.length, 'assentamento recebeu', 'assentamentos receberam')}`} className="larga">
      {vistos.map((x, i) => <Barra key={x.id ?? 'sem'} nome={x.nome ?? 'Sem assentamento'} parte={x.q / maior} valor={quantos(x.q)} ambar={muito.has(x.id)} i={i} diz={`${x.nome ?? 'Sem assentamento'}: ${comNome(x.q, l.unidade, l.tipo)} para ${gente(x.pessoas)}, média de ${quantos(Math.round(x.q / x.pessoas))}`} tocar={x.id ? () => ver(x.id!) : undefined} />)}
      {mais}
      {muito.size > 0 && <p className="ent-nota">Em amarelo, onde poucas pessoas levaram muito: a média por pessoa passa do dobro da média do lote.</p>}
    </Bloco>
  );
}
