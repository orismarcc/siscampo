import { useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, KeyRound, PencilLine, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Contorno, useMoldura } from '@/components/vivo';
import { inteiro } from '@/lib/analises';
import { agrupar, camposVisiveis, colunaPorExtenso, diaPorExtenso, frase, hora, nomeDaColuna, nomeDoCampo, periodo, tituloDaMudanca, tomDa, troca, type Mudanca, type ParteDoDiario, type Passo, type Tom } from '@/lib/auditoria';
import { chaveDoDia } from '@/lib/calendario';
import { cn } from '@/lib/utils';

const ICONES = { novo: Plus, mudou: PencilLine, excluiu: Trash2, acesso: KeyRound };
export function Icone({ tom }: { tom: Tom }) { const I = ICONES[tom]; return <span className="aud-icone" data-tom={tom} aria-hidden><I strokeWidth={2.3} /></span>; }
/** A frase com quem fez e de quem é em destaque. */
export function Frase({ m, nomes }: { m: Mudanca; nomes: Record<string, string> }) {
  const f = frase(m, tituloDaMudanca(m, nomes), nomes);
  return <><b>{f.quem}</b> {f.acao}{f.alvo && <> <b>{f.alvo}</b></>}</>;
}

const PASSOS: { id: Passo; nome: string }[] = [{ id: 'dia', nome: 'Dias' }, { id: 'semana', nome: 'Semanas' }, { id: 'mes', nome: 'Meses' }];
/** Sete colunas: cada uma é um dia, uma semana ou um mês. Tocar em uma mostra só ela. */
export function Colunas({ d, passo, coluna, noPresente, mudarPasso, escolher, andar }: { d: ParteDoDiario; passo: Passo; coluna: string | null; noPresente: boolean; mudarPasso: (p: Passo) => void; escolher: (c: string | null) => void; andar: (s: -1 | 1) => void }) {
  const maior = Math.max(1, ...d.colunas.map((c) => c.n)), { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', passo);
  const seta = 'vivo-tecla h-11 w-11 shrink-0 bg-card';
  return (
    <section aria-label="Quando mudou" className="relative rounded-2xl border-[1.5px] bg-card">
      <Contorno />
      <div className="flex flex-wrap items-center gap-2 p-2.5">
        <Button variant="outline" size="icon" className={seta} aria-label="Período anterior" onClick={() => andar(-1)}><ChevronLeft className="h-5 w-5" /></Button>
        <p aria-live="polite" className="min-w-0 flex-1 text-center text-[17px] font-bold leading-tight sm:flex-none sm:px-2">{d.colunas.length ? periodo(d.colunas[0].ini, d.colunas[6].ini, passo) : ''}</p>
        <Button variant="outline" size="icon" className={seta} aria-label="Período seguinte" disabled={noPresente} onClick={() => andar(1)}><ChevronRight className="h-5 w-5" /></Button>
        <div ref={caixa} role="group" aria-label="Juntar por" className="relative flex w-full gap-1 rounded-xl border-[1.5px] p-1 sm:ml-auto sm:w-max">
          <span ref={moldura} aria-hidden className="vivo-moldura absolute inset-y-1 left-0 rounded-lg bg-primary" />
          {PASSOS.map((p) => <button key={p.id} type="button" aria-pressed={passo === p.id} onClick={() => mudarPasso(p.id)} className={cn('relative min-h-[44px] flex-auto rounded-lg px-4 text-[15px] font-semibold transition-colors', passo === p.id ? 'text-primary-foreground' : 'text-foreground')}>{p.nome}</button>)}
        </div>
      </div>
      <div className="overflow-hidden rounded-b-[14px] border-t-[1.5px]"><div className="aud-colunas" role="group" aria-label="Escolher um período">
        {d.colunas.map((c, i) => (
          <button key={i} type="button" aria-pressed={coluna === c.ini} data-zero={!c.n} onClick={() => escolher(coluna === c.ini ? null : c.ini)} style={{ '--h': c.n / maior, '--i': i } as CSSProperties}
            aria-label={`${colunaPorExtenso(c.ini, passo)}: ${inteiro(c.n)} ${c.n === 1 ? 'mudança' : 'mudanças'}`}>
            <i aria-hidden /><b>{inteiro(c.n)}</b><span>{nomeDaColuna(c.ini, passo)}</span>
          </button>))}
      </div></div>
    </section>
  );
}

const CABEM = 3;
function Linha({ m, i, nomes, abrir }: { m: Mudanca; i: number; nomes: Record<string, string>; abrir: (m: Mudanca, de: HTMLElement) => void }) {
  const campos = m.acao === 'UPDATE' ? camposVisiveis(m.campos) : [], servico = m.servico && m.tabela === 'services' ? nomes[m.servico] : null, tom = tomDa(m);
  return (
    <li style={{ '--i': i } as CSSProperties}>
      <button type="button" data-tom={tom} className="aud-linha" onClick={(e) => abrir(m, e.currentTarget)}>
        <Icone tom={tom} />
        <span className="aud-frase"><Frase m={m} nomes={nomes} /> <span className="whitespace-nowrap text-[15px] text-foreground/75">às {hora(m.em)}</span>{servico && <span className="block text-[15px] text-foreground/75">{servico}</span>}</span>
        {!!campos.length && <span className="aud-trocas">
          {campos.slice(0, CABEM).map((c) => { const t = troca(c, m.antes[c], m.depois[c], nomes); return <span key={c} className="aud-troca"><span className="text-foreground/75">{nomeDoCampo(c)}:</span><s className="line-clamp-2">{t.antes}</s><span role="img" aria-label="virou">→</span><b className="line-clamp-2 font-semibold">{t.depois}</b></span>; })}
          {campos.length > CABEM && <span className="text-[15px] text-foreground/75">e mais {campos.length - CABEM} {campos.length - CABEM === 1 ? 'mudança' : 'mudanças'}</span>}
        </span>}
      </button>
    </li>
  );
}

export function Diario({ linhas, nomes, abrir }: { linhas: Mudanca[]; nomes: Record<string, string>; abrir: (m: Mudanca, de: HTMLElement) => void }) {
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const dias = new Map<string, ReturnType<typeof agrupar>>();
  agrupar(linhas, nomes).forEach((g) => { const d = chaveDoDia(new Date(g.primeira.em)); dias.set(d, [...(dias.get(d) ?? []), g]); });
  let n = 0;
  return (
    <div className="space-y-5">{[...dias].map(([dia, grupos]) => (
      <section key={dia} aria-label={diaPorExtenso(dia)}>
        <h2 className="mb-1.5 text-[19px] font-bold tracking-tight">{diaPorExtenso(dia)}</h2>
        <ul className="aud-fio">{grupos.flatMap((g) => {
          const aberto = abertos.has(g.primeira.id), l = [<Linha key={g.primeira.id} m={g.primeira} i={n++} nomes={nomes} abrir={abrir} />];
          if (g.resto.length) l.push(
            <li key={`${g.primeira.id}+`} className="py-1 pl-[51px]"><button type="button" aria-expanded={aberto} onClick={() => setAbertos((s) => { const x = new Set(s); if (aberto) x.delete(g.primeira.id); else x.add(g.primeira.id); return x; })} className="vivo-tecla inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] bg-card px-3.5 text-[15px] font-semibold">
              <ChevronDown aria-hidden className={cn('h-5 w-5', aberto && 'rotate-180')} />{aberto ? 'Recolher as iguais' : `Mais ${inteiro(g.resto.length)} iguais`}</button></li>);
          if (aberto) l.push(...g.resto.map((m, i) => <Linha key={m.id} m={m} i={i} nomes={nomes} abrir={abrir} />));
          return l;
        })}</ul>
      </section>))}</div>
  );
}
