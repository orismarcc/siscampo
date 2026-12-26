import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCreateDeliveryLot, useDemandTypes, useResponsibleTechnicians, useUpdateDeliveryLot } from '@/hooks/useSupabaseData';
import { diaDeHoje } from '@/lib/dams';
import { comNome, type Lote } from '@/lib/entregas';

const UNIDADES = ['unidade', 'kg', 'g', 'ton', 'saco', 'caixa', 'litro', 'ml', 'dose'], CAIXA = 'h-12 w-full rounded-md border border-input bg-background px-3 text-base disabled:opacity-70';

/** Cadastra um lote ou muda os dados dele. Só fecha depois que o banco confirma. */
export function CadastroLote({ l, fechar, criado }: { l: Lote | null; fechar: () => void; criado: (id: string) => void }) {
  const { data: tipos = [] } = useDemandTypes(), { data: tecnicos = [] } = useResponsibleTechnicians(), criar = useCreateDeliveryLot(), mudar = useUpdateDeliveryLot(), gravando = criar.isPending || mudar.isPending;
  const [f, setF] = useState({ tipo: l?.tipo_id ?? '', nome: l?.nome ?? '', q: l ? String(l.inicial) : '', unidade: l?.unidade ?? 'unidade', fornecedor: l?.fornecedor ?? '', chegou: l ? l.chegou ?? '' : diaDeHoje(), tecnico: l?.tecnico_id ?? '', notas: l?.notas ?? '', termo: l?.usa_termo ?? false, objeto: l?.termo_objeto ?? '' });
  const [erro, setErro] = useState<{ campo: string; texto: string } | null>(null), usado = l ? l.entregue + l.reservado : 0;
  const por = (x: Partial<typeof f>) => { setF((a) => ({ ...a, ...x })); setErro(null); };
  const lista = (tipos as any[]).filter((t) => t.category === 'entregas' && (t.is_active !== false || t.id === l?.tipo_id));
  const salvar = async () => {
    const q = Number(f.q);
    if (!f.tipo) return setErro({ campo: 'tipo', texto: 'Escolha o que este lote entrega.' });
    if (!f.nome.trim()) return setErro({ campo: 'nome', texto: 'Dê um nome ao lote.' });
    if (!(q > 0)) return setErro({ campo: 'q', texto: 'Informe a quantidade.' });
    if (q < usado) return setErro({ campo: 'q', texto: `Já saíram ou estão reservados ${comNome(usado, l!.unidade, l!.tipo)}. O total não pode ser menor.` });
    if (f.termo && !f.objeto.trim()) return setErro({ campo: 'objeto', texto: 'Escreva o que será entregue, como "mudas de açaí".' });
    const dados = { demand_type_id: f.tipo, name: f.nome.trim(), initial_quantity: q, unit: f.unidade, supplier: f.fornecedor.trim() || null, lot_date: f.chegou || null, notes: f.notas.trim() || null, responsible_technician_id: f.tecnico || null, usa_termo_padrao: f.termo, termo_objeto: f.termo ? f.objeto.trim() : l?.termo_objeto ?? null };
    try { if (l) { await mudar.mutateAsync({ id: l.id, ...dados }); fechar(); } else { const x = await criar.mutateAsync(dados); fechar(); criado((x as { id: string }).id); } } catch { /* o aviso já apareceu; a janela fica aberta */ }
  };
  const aviso = (campo: string) => erro?.campo === campo && <p id={`ent-erro-${campo}`} role="alert" className="text-sm font-medium text-destructive">{erro.texto}</p>, liga = (campo: string) => ({ 'aria-invalid': erro?.campo === campo, 'aria-describedby': erro?.campo === campo ? `ent-erro-${campo}` : undefined });
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !gravando) fechar(); }}>
      <DialogContent className="ent max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{l ? 'Editar lote' : 'Novo lote'}</DialogTitle><DialogDescription>{l ? 'As entregas já feitas continuam como estão.' : 'O estoque baixa sozinho a cada entrega.'}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!gravando) void salvar(); }}>
          <div className="space-y-1.5"><Label htmlFor="lo-tipo">O que será entregue</Label><select id="lo-tipo" className={CAIXA} disabled={usado > 0} value={f.tipo} onChange={(e) => por({ tipo: e.target.value })} {...liga('tipo')}><option value="">Escolha</option>{lista.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>{usado > 0 && <p className="text-sm text-foreground/75">Não muda porque o lote já tem entregas.</p>}{aviso('tipo')}</div>
          <div className="space-y-1.5"><Label htmlFor="lo-nome">Nome do lote</Label><Input id="lo-nome" value={f.nome} maxLength={120} autoComplete="off" placeholder="Ex.: Mudas de caju 2027" onChange={(e) => por({ nome: e.target.value })} className="h-12 text-base" {...liga('nome')} />{aviso('nome')}</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="lo-q">Quantidade</Label><Input id="lo-q" type="number" inputMode="decimal" min="0.001" step="0.001" value={f.q} onChange={(e) => por({ q: e.target.value })} className="h-12 text-base" {...liga('q')} /></div>
            <div className="space-y-1.5"><Label htmlFor="lo-un">Unidade</Label><select id="lo-un" className={CAIXA} value={f.unidade} onChange={(e) => por({ unidade: e.target.value })}>{[...new Set([f.unidade, ...UNIDADES])].map((u) => <option key={u}>{u}</option>)}</select></div>
          </div>{aviso('q')}
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="lo-forn">Fornecedor (se quiser)</Label><Input id="lo-forn" value={f.fornecedor} maxLength={120} onChange={(e) => por({ fornecedor: e.target.value })} className="h-12 text-base" /></div><div className="space-y-1.5"><Label htmlFor="lo-dia">Chegou em</Label><Input id="lo-dia" type="date" value={f.chegou} onChange={(e) => por({ chegou: e.target.value })} className="h-12 text-base" /></div></div>
          {(tecnicos as any[]).length > 0 && <div className="space-y-1.5"><Label htmlFor="lo-tec">Responsável técnico</Label><select id="lo-tec" className={CAIXA} value={f.tecnico} onChange={(e) => por({ tecnico: e.target.value })}><option value="">Nenhum</option>{(tecnicos as any[]).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>}
          <div className="space-y-1.5"><Label htmlFor="lo-obs">Observações (se quiser)</Label><Textarea id="lo-obs" rows={2} value={f.notas} onChange={(e) => por({ notas: e.target.value })} className="text-base" /></div>
          <div className="rounded-md border p-3"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={f.termo} onChange={(e) => por({ termo: e.target.checked })} className="h-6 w-6 shrink-0 accent-[hsl(var(--primary))]" />Usar o modelo de termo da Secretaria</label>
            {f.termo && <div className="mt-2 space-y-1.5"><Label htmlFor="lo-obj">O que vai escrito no termo</Label><Input id="lo-obj" value={f.objeto} placeholder="Ex.: mudas de açaí" onChange={(e) => por({ objeto: e.target.value })} className="h-12 text-base" {...liga('objeto')} />{aviso('objeto')}</div>}</div>
          <Button type="submit" className="vivo-tecla h-12 w-full text-base" disabled={gravando}>{gravando && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}{l ? 'Salvar' : 'Cadastrar lote'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
