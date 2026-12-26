import { useState, type CSSProperties } from 'react';
import { ChevronRight } from 'lucide-react';
import { NumeroVivo } from '@/components/vivo';
import { Cena } from '@/components/servicos/Cartao';
import { inteiro } from '@/lib/analises';
import { NOME_DA_SITUACAO, comNome, porcento, quantos, situacaoDoLote, type Lote } from '@/lib/entregas';

export const Selo = ({ tom, children }: { tom: string; children: React.ReactNode }) => <span className="ent-selo" data-tom={tom}>{children}</span>;
/** A foto do serviço que o lote entrega. */
export const Foto = ({ tipo, caminho, fotos, className }: { tipo: string | null; caminho: string | null; fotos?: Record<string, string>; className?: string }) => <Cena s={{ nome: tipo ?? '', grupo: 'entregas', maquina: null }} foto={caminho ? fotos?.[caminho] : undefined} className={className} />;

/** Verde é o que já foi entregue; amarelo, o que está marcado; vazio, o que resta. */
export function Estoque({ l }: { l: Lote }) {
  const e = l.inicial > 0 ? Math.min(100, (l.entregue / l.inicial) * 100) : 0, r = l.inicial > 0 ? Math.min(100 - e, (l.reservado / l.inicial) * 100) : 0;
  return <div className="ent-estoque" role="img" aria-label={`${porcento(l.entregue, l.inicial)}% entregue${l.reservado > 0 ? `, ${porcento(l.reservado, l.inicial)}% reservado` : ''}`}><i style={{ width: `${e}%`, background: 'var(--ent-forte)' }} /><i style={{ width: `${r}%`, background: 'var(--ent-ambar)' }} /></div>;
}

function CartaoDoLote({ l, i, fotos, abrir }: { l: Lote; i: number; fotos?: Record<string, string>; abrir: (id: string) => void }) {
  const s = situacaoDoLote(l), falta = s === 'falta', n = falta ? l.esperam : l.receberam;
  return (
    <li className="vivo-entra" style={{ '--i': i } as CSSProperties}>
      <button type="button" className="ent-lote" onClick={() => abrir(l.id)}>
        <Foto tipo={l.tipo} caminho={l.foto} fotos={fotos} />
        <span className="block w-full px-4 pb-2 pt-3.5">
          <span className="flex items-start justify-between gap-3"><strong className="min-w-0 text-balance break-words text-[19px] leading-tight">{l.nome}</strong><Selo tom={s}>{NOME_DA_SITUACAO[s]}</Selo></span>
          <span className="mb-2 mt-1 flex flex-wrap items-baseline gap-x-2.5"><NumeroVivo texto={inteiro(n)} className="text-[34px] font-extrabold tracking-tight text-primary" /><span>{falta ? (n === 1 ? 'entrega para fazer' : 'entregas para fazer') : n === 1 ? 'produtor recebeu' : 'produtores receberam'}</span></span>
          <Estoque l={l} />
          <span className="ent-dados mt-1.5 block">
            <span className="flex items-baseline justify-between gap-3 py-2"><span>{falta && !l.entregue ? 'Reservado' : 'Entregue'}</span><b className="text-right tabular-nums">{quantos(falta && !l.entregue ? l.reservado : l.entregue)} de {comNome(l.inicial, l.unidade, l.tipo)}</b></span>
            <span className="flex items-baseline justify-between gap-3 border-t py-2"><span>{falta && !l.entregue ? 'Assentamentos' : s === 'novo' || falta ? 'Disponível' : 'Sobrou'}</span><b className="tabular-nums">{falta && !l.entregue ? inteiro(l.lugares) : quantos(l.restante)}</b></span>
          </span>
        </span>
        <span className="ent-pe w-full"><span className="ent-link">{falta ? 'Ver quem falta receber' : s === 'novo' ? 'Ver o lote' : 'Ver quem recebeu'}<ChevronRight aria-hidden className="h-5 w-5" /></span></span>
      </button>
    </li>
  );
}

/** Quem tem entrega para fazer vem primeiro; depois, os lotes mais novos. */
export function Lotes({ lotes, fotos, abrir, quantosAntes = 12 }: { lotes: Lote[]; fotos?: Record<string, string>; abrir: (id: string) => void; quantosAntes?: number }) {
  const [tudo, setTudo] = useState(false), ordem = [...lotes].sort((a, b) => Number(b.esperam > 0) - Number(a.esperam > 0)), vistos = tudo ? ordem : ordem.slice(0, quantosAntes);
  return (
    <>
      <ul className="ent-lotes">{vistos.map((l, i) => <CartaoDoLote key={l.id} l={l} i={i} fotos={fotos} abrir={abrir} />)}</ul>
      {vistos.length < ordem.length && <button type="button" className="vivo-tecla mt-4 min-h-12 w-full rounded-xl border-[1.5px] bg-card px-5 font-semibold sm:w-auto" onClick={() => setTudo(true)}>Ver os {inteiro(ordem.length)} lotes</button>}
    </>
  );
}
