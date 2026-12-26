import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCreateDemandType, useUpdateDemandType } from '@/hooks/useSupabaseData';
import { DEMAND_CATEGORIES, OPERATION_TYPES, type Servico } from '@/lib/servicos';
import { normalizeText } from '@/lib/text';

const CAIXA = 'h-12 w-full rounded-md border border-input bg-background px-3 text-base';

/** Cadastra um serviço ou muda os dados dele. Só vai para o banco o que mudou. */
export function Cadastro({ s, servicos, fechar, criado }: { s: Servico | null; servicos: Servico[]; fechar: () => void; criado: (id: string) => void }) {
  const antes = { name: s?.nome ?? '', category: s?.grupo ?? '', operation_type: s?.maquina ?? '', description: s?.descricao ?? '', charges_fuel_by_distance: s?.distancia ?? false };
  const [f, setF] = useState(antes), [erro, setErro] = useState<{ campo: 'name' | 'category'; texto: string } | null>(null), criar = useCreateDemandType(), mudar = useUpdateDemandType(), gravando = criar.isPending || mudar.isPending;
  const por = (x: Partial<typeof antes>) => { setF((a) => ({ ...a, ...x })); setErro(null); };
  const salvar = async () => {
    const name = f.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) return setErro({ campo: 'name', texto: 'Escreva o nome do serviço.' });
    if (servicos.some((x) => x.id !== s?.id && normalizeText(x.nome) === normalizeText(name))) return setErro({ campo: 'name', texto: 'Já existe um serviço com esse nome.' });
    if (!f.category && !(s && !s.grupo)) return setErro({ campo: 'category', texto: 'Escolha o grupo.' });
    const novo = { ...f, name, description: f.description.trim() }, vazio = (v: string | boolean) => (v === '' ? null : v);
    try {
      if (!s) { const x = await criar.mutateAsync({ name, category: novo.category, operation_type: novo.operation_type || null, description: novo.description || null, charges_fuel_by_distance: novo.charges_fuel_by_distance }); fechar(); return criado((x as { id: string }).id); }
      const mudou = Object.fromEntries(Object.entries(novo).filter(([k, v]) => v !== antes[k as keyof typeof antes]).map(([k, v]) => [k, vazio(v)]));
      if (Object.keys(mudou).length) await mudar.mutateAsync({ id: s.id, ...mudou });
      fechar();
    } catch { /* o aviso já apareceu; a janela fica aberta */ }
  };
  const aviso = (campo: 'name' | 'category') => erro?.campo === campo && <p id={`erro-${campo}`} role="alert" className="text-sm font-medium text-destructive">{erro.texto}</p>;
  const mudouLado = !!s?.em_uso && f.category !== antes.category && (f.category === 'entregas') !== (antes.category === 'entregas');
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !gravando) fechar(); }}>
      <DialogContent className="srv max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{s ? 'Editar serviço' : 'Novo serviço'}</DialogTitle><DialogDescription>{s ? 'O que mudar aqui aparece em todo o sistema.' : 'Já nasce ligado. A foto você coloca em seguida, na ficha.'}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!gravando) void salvar(); }}>
          <div className="space-y-1.5"><Label htmlFor="srv-nome">Nome</Label><Input id="srv-nome" value={f.name} maxLength={100} autoComplete="off" onChange={(e) => por({ name: e.target.value })} aria-invalid={erro?.campo === 'name'} aria-describedby={erro?.campo === 'name' ? 'erro-name' : undefined} className="h-12 text-base" />{aviso('name')}</div>
          <div className="space-y-1.5"><Label htmlFor="srv-grupo">Grupo</Label>
            <select id="srv-grupo" value={f.category} onChange={(e) => por({ category: e.target.value })} aria-invalid={erro?.campo === 'category'} aria-describedby={erro?.campo === 'category' ? 'erro-category' : undefined} className={CAIXA}>
              {!antes.category && <option value="">{s ? 'Sem grupo' : 'Escolha'}</option>}{DEMAND_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>{aviso('category')}
            {mudouLado && <p className="text-sm text-foreground/75">Os registros que já existem ficam onde estão. Só os números deste cartão passam a contar {f.category === 'entregas' ? 'entregas' : 'atendimentos'}.</p>}</div>
          {(f.category === 'patrulha_mecanizada' || antes.operation_type) && (
            <div className="space-y-1.5"><Label htmlFor="srv-maquina">Conta em Análises como</Label>
              <select id="srv-maquina" value={f.operation_type} onChange={(e) => por({ operation_type: e.target.value })} className={CAIXA}><option value="">Nenhuma destas</option>{OPERATION_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>)}
          <div className="space-y-1.5"><Label htmlFor="srv-desc">Descrição (se quiser)</Label><Textarea id="srv-desc" rows={2} maxLength={500} value={f.description} onChange={(e) => por({ description: e.target.value })} className="text-base" /></div>
          {(f.category !== 'entregas' || f.charges_fuel_by_distance) && <label className="flex min-h-12 items-center gap-3 rounded-md border px-3 py-2"><input type="checkbox" checked={f.charges_fuel_by_distance} onChange={(e) => por({ charges_fuel_by_distance: e.target.checked })} className="h-6 w-6 shrink-0 accent-[hsl(var(--primary))]" />Cobrar combustível pela distância</label>}
          <Button type="submit" className="vivo-tecla h-12 w-full text-base" disabled={gravando}>{gravando && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}{s ? 'Salvar' : 'Cadastrar'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
