import { useMemo, useState } from 'react';
import { Check, Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useSalvarEntregas, type EntregaAberta } from '@/hooks/useEntregas';
import { useProdutoresDoFormulario } from '@/hooks/useProdutoresPagina';
import { useDeliveryLots, useDemandTypes } from '@/hooks/useSupabaseData';
import { diaDeHoje } from '@/lib/dams';
import { comNome, type EntregaParaSalvar } from '@/lib/entregas';
import { diaLocal } from '@/lib/produtores';
import { normalizeText, phoneMatches } from '@/lib/text';

const CAIXA = 'h-12 w-full rounded-md border border-input bg-background px-3 text-base';
interface Parte { k: number; tipo: string; lotes: Record<string, string>; q: string }
export interface Comeco { tipo?: string; lote?: string }

/** Procura pelo nome, CPF ou telefone e mostra os primeiros. */
function QuemRecebe({ gente, valor, escolher, erro }: { gente: any[]; valor: string; escolher: (id: string) => void; erro?: string }) {
  const [busca, setBusca] = useState(''), dono = gente.find((p) => p.id === valor), numeros = busca.replace(/\D/g, '');
  const achados = useMemo(() => { const t = normalizeText(busca.trim()); return t.length < 2 ? [] : gente.filter((p) => normalizeText(p.name).includes(t) || (numeros.length >= 3 && String(p.cpf ?? '').replace(/\D/g, '').includes(numeros)) || phoneMatches(p.phone, busca)).slice(0, 6); }, [gente, busca, numeros]);
  if (dono) return <div className="flex min-h-14 items-center gap-3 rounded-xl border-[1.5px] border-primary px-3.5 py-2"><Check aria-hidden className="h-5 w-5 shrink-0 text-primary" /><p className="min-w-0 flex-1"><b className="block break-words leading-tight">{dono.name}</b><span className="text-[15px] text-foreground/75">{dono.settlements?.name ?? 'Sem assentamento'}</span></p><button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border" aria-label="Trocar o produtor" onClick={() => escolher('')}><X className="h-5 w-5" /></button></div>;
  return (
    <div>
      <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input id="en-quem" type="search" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, CPF ou telefone" aria-invalid={!!erro} className="h-12 pl-11 text-base" /></div>
      {achados.length > 0 && <ul className="mt-2 overflow-hidden rounded-xl border-[1.5px] [&>li+li]:border-t">{achados.map((p) => <li key={p.id}><button type="button" className="block min-h-12 w-full px-3.5 py-2 text-left hover:bg-accent" onClick={() => { escolher(p.id); setBusca(''); }}><b className="block break-words leading-tight">{p.name}</b><span className="text-[15px] text-foreground/75">{p.settlements?.name ?? 'Sem assentamento'}</span></button></li>)}</ul>}
      {busca.trim().length > 1 && !achados.length && <p className="mt-2 text-[15px]">Ninguém encontrado. Cadastre a pessoa em Produtores primeiro.</p>}
    </div>
  );
}

function UmaEntrega({ p, n, tipos, antes, mudar, tirar }: { p: Parte; n: number | null; tipos: any[]; antes: Record<string, number>; mudar: (x: Partial<Parte>) => void; tirar?: () => void }) {
  const { data, isLoading, isError, refetch } = useDeliveryLots(p.tipo || undefined), nomeTipo = tipos.find((t) => t.id === p.tipo)?.name ?? null;
  const lotes = p.tipo ? (data ?? []).map((l) => ({ ...l, livre: Number(l.remaining_quantity ?? 0) + (antes[l.id] ?? 0) })).filter((l) => l.livre > 0 || p.lotes[l.id] !== undefined) : [];
  return (
    <fieldset className={n ? 'space-y-3 rounded-xl border-[1.5px] p-3.5' : 'space-y-3'}>
      {n && <legend className="px-1.5 font-bold">Entrega {n}</legend>}
      <div className="space-y-1.5"><Label htmlFor={`en-tipo-${p.k}`}>O que será entregue</Label><select id={`en-tipo-${p.k}`} className={CAIXA} value={p.tipo} onChange={(e) => mudar({ tipo: e.target.value, lotes: {}, q: '' })}><option value="">Escolha</option>{tipos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
      {p.tipo && (isLoading ? <Skeleton className="h-14 rounded-xl" /> : isError ? <p role="alert">Os lotes não carregaram. <button type="button" className="font-bold text-primary underline" onClick={() => void refetch()}>Tentar de novo</button></p>
        : (data ?? []).length ? <div className="space-y-2"><p className="text-sm font-medium">De qual lote</p>
          {!lotes.length && <p className="rounded-xl border-[1.5px] border-dashed p-3.5">Todos os lotes deste tipo acabaram.</p>}
          {lotes.map((l) => { const marcado = p.lotes[l.id] !== undefined; return (
            <div key={l.id} className={`rounded-xl border-[1.5px] px-3.5 ${marcado ? 'border-primary' : ''}`}>
              <label className="flex min-h-14 items-center gap-3 py-2"><input type="checkbox" checked={marcado} onChange={(e) => { const x = { ...p.lotes }; if (e.target.checked) x[l.id] = ''; else delete x[l.id]; mudar({ lotes: x }); }} className="h-6 w-6 shrink-0 accent-[hsl(var(--primary))]" /><span className="min-w-0"><b className="block break-words leading-tight">{l.name}</b><span className="text-[15px] text-foreground/75">Pode usar {comNome(l.livre, l.unit, nomeTipo)}</span></span></label>
              {marcado && <div className="space-y-1.5 pb-3.5"><Label htmlFor={`en-q-${p.k}-${l.id}`}>Quantidade</Label><Input id={`en-q-${p.k}-${l.id}`} type="number" inputMode="decimal" min="0.001" step="0.001" value={p.lotes[l.id]} onChange={(e) => mudar({ lotes: { ...p.lotes, [l.id]: e.target.value } })} className="h-12 text-base" />{Number(p.lotes[l.id]) > l.livre && <p role="alert" className="text-sm font-medium text-destructive">O lote só tem {comNome(l.livre, l.unit, nomeTipo)}.</p>}</div>}
            </div>); })}</div>
        : <div className="space-y-1.5"><Label htmlFor={`en-q-${p.k}`}>Quantidade</Label><Input id={`en-q-${p.k}`} type="number" inputMode="decimal" min="0.001" step="0.001" value={p.q} onChange={(e) => mudar({ q: e.target.value })} className="h-12 text-base" /><p className="text-sm text-foreground/75">Este tipo ainda não tem lote cadastrado.</p></div>)}
      {tirar && <button type="button" className="inline-flex min-h-11 items-center gap-2 font-semibold text-destructive" onClick={tirar}><Trash2 aria-hidden className="h-5 w-5" />Tirar esta entrega</button>}
    </fieldset>
  );
}

/** Nova entrega (uma ou várias para a mesma pessoa) ou mudança em uma que já existe. */
export function CadastroEntrega({ e, comeco, fechar, criada }: { e: EntregaAberta | null; comeco?: Comeco; fechar: () => void; criada: (id: string) => void }) {
  const { produtores, pronto } = useProdutoresDoFormulario(true, fechar), { data: todosTipos } = useDemandTypes(), salvar = useSalvarEntregas(), hoje = diaDeHoje(), jaFeita = e?.status === 'completed';
  const antes = useMemo(() => Object.fromEntries((e?.delivery_items ?? []).map((i) => [i.lot_id, Number(i.quantity)])), [e]);
  const [quem, setQuem] = useState(e?.producer_id ?? ''), [partes, setPartes] = useState<Parte[]>([{ k: 1, tipo: e?.demand_type_id ?? comeco?.tipo ?? '', lotes: e ? Object.fromEntries(Object.entries(antes).map(([k, v]) => [k, String(v)])) : comeco?.lote ? { [comeco.lote]: '' } : {}, q: e && !e.delivery_items.length ? String(e.quantity) : '' }]);
  const [inicio, setInicio] = useState(e?.delivery_date_start?.slice(0, 10) ?? ''), [fim, setFim] = useState(e?.delivery_date_end?.slice(0, 10) ?? ''), [feita, setFeita] = useState(jaFeita), [dia, setDia] = useState(e?.completed_at ? diaLocal(e.completed_at) : hoje), [notas, setNotas] = useState(e?.notes ?? ''), [erro, setErro] = useState('');
  const tipos = ((todosTipos ?? []) as any[]).filter((t) => t.category === 'entregas' && (t.is_active !== false || t.id === e?.demand_type_id));
  const mudar = (k: number, x: Partial<Parte>) => { setErro(''); setPartes((l) => l.map((p) => (p.k === k ? { ...p, ...x } : p))); };
  const enviar = async () => {
    if (!quem) return setErro('Escolha quem vai receber.');
    const escolhidos = partes.flatMap((p) => Object.keys(p.lotes));
    for (const p of partes) {
      if (!p.tipo) return setErro('Escolha o que será entregue.');
      const l = Object.values(p.lotes);
      if (l.length ? l.some((q) => !(Number(q) > 0)) : !(Number(p.q) > 0)) return setErro(l.length || p.q !== '' ? 'Informe a quantidade.' : 'Escolha o lote e a quantidade.');
    }
    if (new Set(escolhidos).size < escolhidos.length) return setErro('O mesmo lote foi escolhido duas vezes. Use um lote em cada entrega.');
    if (inicio && fim && fim < inicio) return setErro('A data final vem antes da inicial.');
    if (feita && (!dia || dia > hoje)) return setErro('O dia da entrega vai até hoje.');
    const l: EntregaParaSalvar[] = partes.map((p) => ({ id: e?.id, produtor: quem, tipo: p.tipo, itens: Object.entries(p.lotes).map(([lote, q]) => ({ lote, q: Number(q) })), quantidade: Object.keys(p.lotes).length ? null : Number(p.q), inicio: inicio || null, fim: fim || null, notas: notas.trim(), dia: feita ? dia : null }));
    try { const ids = await salvar.mutateAsync(l); fechar(); if (!e) criada(ids[0]); } catch { /* o aviso já apareceu; o que foi digitado continua aqui */ }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !salvar.isPending) fechar(); }}>
      <DialogContent className="ent max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{e ? 'Editar entrega' : 'Nova entrega'}</DialogTitle><DialogDescription>{e ? 'O estoque do lote se ajusta sozinho.' : 'O estoque do lote baixa sozinho.'}</DialogDescription></DialogHeader>
        {!pronto || !todosTipos ? <div role="status" aria-label="Carregando" className="space-y-3">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-12" />)}</div> : (
          <form className="space-y-4" onSubmit={(x) => { x.preventDefault(); if (!salvar.isPending) void enviar(); }}>
            <div className="space-y-1.5"><Label htmlFor="en-quem">Quem vai receber</Label><QuemRecebe gente={produtores!} valor={quem} escolher={(id) => { setQuem(id); setErro(''); }} /></div>
            {partes.map((p, i) => <UmaEntrega key={p.k} p={p} n={partes.length > 1 ? i + 1 : null} tipos={tipos} antes={antes} mudar={(x) => mudar(p.k, x)} tirar={partes.length > 1 ? () => setPartes((l) => l.filter((x) => x.k !== p.k)) : undefined} />)}
            {!e && <button type="button" className="ent-link" onClick={() => setPartes((l) => [...l, { k: Math.max(...l.map((x) => x.k)) + 1, tipo: '', lotes: {}, q: '' }])}><Plus aria-hidden className="h-5 w-5" />Outra entrega para esta pessoa</button>}
            <div className="grid grid-cols-2 items-end gap-3"><div className="space-y-1.5"><Label htmlFor="en-ini">Marcada para (se quiser)</Label><Input id="en-ini" type="date" value={inicio} onChange={(x) => setInicio(x.target.value)} className="h-12 text-base" /></div><div className="space-y-1.5"><Label htmlFor="en-fim">Até (se quiser)</Label><Input id="en-fim" type="date" value={fim} onChange={(x) => setFim(x.target.value)} className="h-12 text-base" /></div></div>
            <div className="rounded-xl border-[1.5px] px-3.5 py-1.5"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={feita} disabled={jaFeita} onChange={(x) => setFeita(x.target.checked)} className="h-6 w-6 shrink-0 accent-[hsl(var(--primary))]" />{jaFeita ? 'Já foi entregue' : 'A pessoa já recebeu'}</label>{feita && <div className="space-y-1.5 pb-2.5"><Label htmlFor="en-dia">Dia da entrega</Label><Input id="en-dia" type="date" max={hoje} value={dia} onChange={(x) => setDia(x.target.value)} className="h-12 text-base" /></div>}</div>
            <div className="space-y-1.5"><Label htmlFor="en-obs">Observações (se quiser)</Label><Textarea id="en-obs" rows={2} value={notas} onChange={(x) => setNotas(x.target.value)} className="text-base" /></div>
            {erro && <p role="alert" className="rounded-xl bg-destructive/10 p-3 font-semibold text-destructive">{erro}</p>}
            <Button type="submit" className="vivo-tecla h-12 w-full text-base" disabled={salvar.isPending}>{salvar.isPending && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}{e ? 'Salvar' : partes.length > 1 ? `Cadastrar ${partes.length} entregas` : 'Cadastrar entrega'}</Button>
          </form>)}
      </DialogContent>
    </Dialog>
  );
}
