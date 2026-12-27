import { useId, useRef, useState } from 'react';
import { Check, FileSpreadsheet, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCpf, isValidDocument, onlyDigits } from '@/lib/documents';
import { diaBr, type Duvida, type Estado, type Pronta } from '@/lib/importar';
import { cn } from '@/lib/utils';

const CAMPO = 'h-12 rounded-xl text-base';
const TECLA = 'vivo-tecla h-12 bg-card px-4 text-base';

/** Escolher ou arrastar o arquivo. */
export function Soltar({ pronto, lendo, enviar }: { pronto: boolean; lendo: boolean; enviar: (f: File) => void }) {
  const [sobre, setSobre] = useState(false), campo = useRef<HTMLInputElement>(null);
  const livre = pronto && !lendo, receber = (f?: File) => { if (f && livre) enviar(f); };
  return (
    <section onDragOver={(e) => { e.preventDefault(); setSobre(livre); }} onDragLeave={() => setSobre(false)} onDrop={(e) => { e.preventDefault(); setSobre(false); receber(e.dataTransfer.files[0]); }}
      className={cn('grid justify-items-center gap-3 rounded-2xl border-2 border-dashed border-primary bg-card px-4 py-9 text-center transition-colors', sobre && 'bg-primary/10')}>
      <span aria-hidden className="grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary"><FileSpreadsheet className="h-8 w-8" /></span>
      <h2 className="text-[22px] font-bold leading-tight tracking-tight">Escolha a planilha de atendimentos</h2>
      <p className="text-[15px] text-foreground/75">Nada entra no sistema antes de você conferir.</p>
      <input ref={campo} type="file" accept=".xlsx,.xls" className="sr-only" tabIndex={-1} aria-label="Arquivo da planilha" onChange={(e) => { receber(e.target.files?.[0]); e.target.value = ''; }} />
      <Button className="vivo-tecla h-[54px] px-7 text-[17px]" disabled={!livre} onClick={() => campo.current?.click()}><Upload className="mr-2 h-5 w-5" />{lendo ? 'Lendo a planilha…' : pronto ? 'Escolher arquivo' : 'Preparando…'}</Button>
      <p className="hidden text-[15px] text-foreground/75 sm:block">Também dá para arrastar o arquivo para cá.</p>
    </section>
  );
}

const linhasDe = (n: number[]) => (n.length === 1 ? `Linha ${n[0]}` : n.length > 12 ? `${n.length} linhas, da ${n[0]} à ${n[n.length - 1]}` : `Linhas ${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`);
const pessoas = (q: string[]) => (q.length > 4 ? `${q.slice(0, 3).join(', ')} e mais ${q.length - 3}` : q.join(', '));

/** Uma dúvida e as linhas que ela resolve. `responder(null)` desfaz. */
export function CartaoDuvida({ d, responder }: { d: Duvida; responder: (v: string | null) => void }) {
  const id = useId(), [texto, setTexto] = useState(''), [erro, setErro] = useState(''), aberta = d.resposta === null;
  const guardar = () => {
    if (d.campo === 'cpf' && !isValidDocument(texto)) return setErro('Confira os números: este CPF não é válido.');
    if (d.campo === 'data' && !texto) return setErro('Escolha a data.');
    setErro(''); responder(d.campo === 'cpf' ? onlyDigits(texto) : texto);
  };
  const semLista = d.resposta === null || (d.opcoes ?? []).some((o) => o.v === d.resposta);
  return (
    <section aria-label={d.titulo} className={cn('rounded-2xl border-[1.5px] bg-card p-4', aberta ? 'border-amber-500/70' : d.tipo === 'repetido' ? '' : 'border-primary/60')}>
      <div className="flex items-start gap-2"><h3 className="min-w-0 flex-1 text-[18px] font-bold leading-snug [overflow-wrap:anywhere]">{d.tipo === 'repetido' && d.chave === 'ja' ? (d.linhas.length === 1 ? '1 atendimento já está no Siscampo' : `${d.linhas.length} atendimentos já estão no Siscampo`) : d.titulo}</h3>{!aberta && d.tipo !== 'repetido' && <span className="flex shrink-0 items-center gap-1 rounded-lg bg-primary/10 px-2 py-0.5 text-[15px] font-semibold text-primary"><Check aria-hidden className="h-4 w-4" />Resolvido</span>}</div>
      <p className="mt-0.5 text-[15px] text-foreground/75 [overflow-wrap:anywhere]">{linhasDe(d.linhas)} · {pessoas(d.quem)}</p>
      {d.ajuda && <p className="mt-1 text-[15px]">{d.ajuda}</p>}
      {(!!d.opcoes?.length || !!d.lista?.length) && (
        <div role="group" aria-label={`Resposta para: ${d.titulo}`} className="mt-3 flex flex-wrap gap-2.5">
          {d.opcoes?.map((o) => <Button key={o.v} variant={d.resposta === o.v ? 'default' : 'outline'} aria-pressed={d.resposta === o.v} className={cn('vivo-tecla h-auto min-h-12 whitespace-normal px-4 py-2 text-left text-base', d.resposta !== o.v && 'bg-card')} onClick={() => responder(d.resposta === o.v ? null : o.v)}>{o.t}</Button>)}
          {!!d.lista?.length && <select aria-label="Escolher da lista" value={semLista ? '' : d.resposta!} onChange={(e) => responder(e.target.value || null)} className={cn('h-12 min-w-0 max-w-full flex-[0_1_230px] rounded-xl border bg-card px-3 text-base', !semLista && 'border-primary font-semibold')}><option value="">{d.opcoes?.length ? 'Outro da lista…' : 'Escolher da lista…'}</option>{d.lista.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
        </div>
      )}
      {d.campo && (aberta ? (
        <form className="mt-3 flex flex-wrap gap-2.5" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
          <Input id={id} aria-label={d.campo === 'cpf' ? `CPF: ${d.titulo}` : 'Data certa'} aria-invalid={!!erro} type={d.campo === 'data' ? 'date' : 'text'} inputMode={d.campo === 'cpf' ? 'numeric' : undefined} autoComplete="off" placeholder={d.campo === 'cpf' ? '000.000.000-00' : undefined} value={texto} onChange={(e) => { setErro(''); setTexto(d.campo === 'cpf' && onlyDigits(e.target.value).length <= 11 ? formatCpf(e.target.value) : e.target.value); }} className={cn(CAMPO, 'min-w-[150px] flex-[1_1_150px] sm:max-w-[220px]')} />
          <Button type="submit" variant="outline" className={TECLA}>{d.campo === 'cpf' ? 'Usar este CPF' : 'Usar esta data'}</Button>
          {erro && <p role="alert" className="w-full text-[15px] font-semibold text-destructive">{erro}</p>}
        </form>
      ) : <p className="mt-3 flex flex-wrap items-center gap-3"><strong>{d.campo === 'cpf' ? formatCpf(d.resposta!) : diaBr(d.resposta!)}</strong><Button variant="outline" className={TECLA} onClick={() => { setTexto(''); responder(null); }}>Mudar</Button></p>)}
    </section>
  );
}

const SELO: Record<Estado, string> = { ok: '', aviso: 'Falta dado', erro: 'Corrigir', fora: 'Fica de fora' };
export function LinhaDaPlanilha({ p }: { p: Pronta }) {
  const selo = SELO[p.estado] || (p.novo ? 'Produtor novo' : '');
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-2.5 border-t px-3.5 py-2.5 first:border-t-0">
      <span className="tabular-nums text-foreground/70"><span className="sr-only">Linha </span>{p.linha.n}</span>
      <span className="min-w-0"><strong className="block leading-snug [overflow-wrap:anywhere]">{p.linha.producerName || '(sem nome)'}</strong><span className="block text-[15px] text-foreground/75 [overflow-wrap:anywhere]">{[p.servico, diaBr(p.dia), p.assentamento].filter(Boolean).join(' · ')}</span></span>
      {selo && <span className={cn('rounded-lg px-2 py-0.5 text-[15px] font-semibold', p.estado === 'erro' || p.estado === 'aviso' ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' : p.estado === 'fora' ? 'bg-muted text-foreground' : 'bg-primary/10 text-primary')}>{selo}</span>}
    </li>
  );
}
