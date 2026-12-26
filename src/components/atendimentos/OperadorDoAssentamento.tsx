import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { buscarTodosDoFiltro } from '@/hooks/useAtendimentosPagina';
import { useAddOperatorSettlement, useReassignServicesOperator, useRemoveOperatorSettlement } from '@/hooks/useSupabaseData';
import { semQuemAtenda } from '@/lib/espera';

type Nomeado = { id: string; name: string };

/** Define quem atende um assentamento e, se quiser, já passa os atendimentos parados de lá para ele. */
export function OperadorDoAssentamento({ aberto, mudarAberto, inicial, assentamentos, operadores, categoriaDoTipo, nomeDoTipo, tiposDe, lugaresDe, maquinaPara }: {
  aberto: boolean; mudarAberto: (v: boolean) => void; inicial: string;
  assentamentos: Nomeado[]; operadores: (Nomeado & { is_active: boolean })[];
  categoriaDoTipo: (tipo: string) => string | undefined; nomeDoTipo: (tipo: string) => string | undefined;
  tiposDe: Record<string, string[]>; lugaresDe: Record<string, string[]>;
  maquinaPara: (servico: any, operador: string) => string | null;
}) {
  const [lugar, setLugar] = useState('');
  const [operador, setOperador] = useState('');
  const [passar, setPassar] = useState(true);
  const incluir = useAddOperatorSettlement();
  const tirar = useRemoveOperatorSettlement();
  const reatribuir = useReassignServicesOperator();
  useEffect(() => { if (aberto) { setLugar(inicial); setOperador(''); setPassar(true); } }, [aberto, inicial]);

  const parados = useQuery({
    queryKey: ['services', 'sem-quem-atenda', lugar],
    enabled: aberto && !!lugar,
    queryFn: async () => {
      const base = { aba: 'active', busca: '', ano: '', tipo: '', categoria: '', status: '', assentamento: lugar, gleba: '', de: '', ate: '', dam: '' };
      const [sem, desativado] = await Promise.all([
        buscarTodosDoFiltro({ ...base, operador: 'sem' }, 'espera'), buscarTodosDoFiltro({ ...base, operador: 'desativado' }, 'espera'),
      ]);
      return [...sem.servicos, ...desativado.servicos];
    },
  });

  const ativos = operadores.filter((o) => o.is_active).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const atendem = ativos.filter((o) => lugaresDe[o.id]?.includes(lugar));
  const escolhido = ativos.find((o) => o.id === operador);
  const jaAtende = !!escolhido && atendem.some((o) => o.id === escolhido.id);
  const paraEle = escolhido ? semQuemAtenda(parados.data ?? [], tiposDe[escolhido.id], categoriaDoTipo) : [];
  const vaiPassar = passar ? paraEle.length : 0;
  const nomeLugar = assentamentos.find((a) => a.id === lugar)?.name ?? '';
  const servicosDe = (id: string) => (tiposDe[id] ?? []).map(nomeDoTipo).filter(Boolean).join(', ') || 'Todos os serviços';
  const gravando = incluir.isPending || reatribuir.isPending;

  const definir = async () => {
    if (!escolhido) return;
    try {
      if (!jaAtende) await incluir.mutateAsync({ operatorId: escolhido.id, settlementId: lugar });
      if (vaiPassar) {
        const maquinas: Record<string, string> = {};
        paraEle.forEach((s) => { const m = maquinaPara(s, escolhido.id); if (m) maquinas[s.id] = m; });
        await reatribuir.mutateAsync({ serviceIds: paraEle.map((s) => s.id), toOperatorId: escolhido.id, maquinas });
      }
      mudarAberto(false);
    } catch { /* cada gravação mostra o próprio aviso; a janela fica aberta para tentar de novo */ }
  };

  return (
    <Dialog open={aberto} onOpenChange={mudarAberto}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Operador do assentamento</DialogTitle>
          <DialogDescription>Escolha o lugar e quem atende lá.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lugar-operador">Assentamento</Label>
            <Select value={lugar} onValueChange={(v) => { setLugar(v); setPassar(true); }}>
              <SelectTrigger id="lugar-operador" className="h-11"><SelectValue placeholder="Escolha o assentamento" /></SelectTrigger>
              <SelectContent>{assentamentos.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {lugar && (
            <div>
              <p className="text-sm font-medium">Quem atende hoje</p>
              {atendem.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Ninguém ainda.</p> : (
                <ul className="mt-1 divide-y rounded-lg border">
                  {atendem.map((o) => (
                    <li key={o.id} className="flex items-center gap-2 pl-3">
                      <span className="min-w-0 flex-1 py-2"><span className="block font-medium">{o.name}</span><span className="block text-sm text-muted-foreground">{servicosDe(o.id)}</span></span>
                      <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Tirar ${o.name} deste assentamento`} disabled={tirar.isPending}
                        onClick={() => tirar.mutate({ operatorId: o.id, settlementId: lugar })}><X className="h-5 w-5" /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {lugar && (
            <div className="space-y-1.5">
              <Label htmlFor="quem-atende">Operador</Label>
              <Select value={operador} onValueChange={(v) => { setOperador(v); setPassar(true); }}>
                <SelectTrigger id="quem-atende" className="h-11"><SelectValue placeholder="Escolha o operador" /></SelectTrigger>
                <SelectContent>{ativos.map((o) => <SelectItem key={o.id} value={o.id}>{o.name} ({servicosDe(o.id)})</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {escolhido && (parados.isLoading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Vendo os atendimentos parados</p>
            : parados.isError ? <p role="alert" className="text-sm text-destructive">Não foi possível ver os atendimentos parados. <button type="button" className="font-medium underline" onClick={() => parados.refetch()}>Tentar de novo</button></p>
              : paraEle.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum atendimento parado aqui para os serviços dele.</p> : (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-amber-100/70 p-3 text-sm font-medium animate-in fade-in-0 duration-200 motion-reduce:animate-none dark:bg-amber-500/10">
                  <Checkbox checked={passar} onCheckedChange={(v) => setPassar(v === true)} className="h-5 w-5" />
                  {paraEle.length === 1 ? 'Passar para ele 1 atendimento aberto que está' : `Passar para ele ${paraEle.length} atendimentos abertos que estão`} sem operador ativo
                </label>
              ))}
          <Button size="lg" className="h-12 w-full whitespace-normal text-base" disabled={!escolhido || gravando || parados.isLoading || (jaAtende && !vaiPassar)} onClick={definir}>
            {gravando && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
            {!escolhido ? 'Escolha o operador' : jaAtende && !vaiPassar ? 'Ele já atende aqui'
              : jaAtende ? `Passar ${vaiPassar} para ${escolhido.name}`
                : vaiPassar ? `Definir e passar ${vaiPassar}` : `Definir para ${nomeLugar}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
