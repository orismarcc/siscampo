import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SeletorFotos } from '@/components/fotos/SeletorFotos';
import { useUpdateService } from '@/hooks/useSupabaseData';
import { toast } from '@/hooks/use-toast';
import { enviarFotosAtendimento } from '@/lib/fotosAtendimento';

/** Finalizar com data e fotos. A janela só fecha depois que o banco confirmou. */
export function FinalizarAtendimento({ servico, fechar }: { servico: any | null; fechar: () => void }) {
  const [data, setData] = useState('');
  const [fotos, setFotos] = useState<File[]>([]);
  const gravar = useUpdateService();
  const queryClient = useQueryClient();
  useEffect(() => { if (servico) { setData(format(new Date(), 'yyyy-MM-dd')); setFotos([]); } }, [servico]);

  const confirmar = () => {
    const id = servico.id;
    gravar.mutate({ id, status: 'completed', completed_at: `${data}T12:00:00.000Z` }, {
      onSuccess: () => {
        fechar();
        // As fotos vão depois: se falharem, a finalização continua valendo.
        if (fotos.length) {
          enviarFotosAtendimento(id, fotos)
            .then((n) => { toast({ title: n === 1 ? '1 foto adicionada ao atendimento' : `${n} fotos adicionadas ao atendimento` }); queryClient.invalidateQueries({ queryKey: ['service_photos', id] }); })
            .catch((e) => toast({ title: 'Atendimento finalizado, mas as fotos não foram enviadas', description: `${e?.message || e}. Adicione depois em "Editar fotos".`, variant: 'destructive' }));
        }
      },
    });
  };

  return (
    <Dialog open={!!servico} onOpenChange={(v) => { if (!v) fechar(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-sm">
        <DialogHeader><DialogTitle>Finalizar atendimento</DialogTitle><DialogDescription>{servico?.producers?.name}</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="painel-data">Data em que terminou</Label><Input id="painel-data" type="date" className="h-11" value={data} onChange={(e) => setData(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Fotos</Label><SeletorFotos fotos={fotos} onChange={setFotos} /></div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={fechar}>Voltar</Button>
          <Button onClick={confirmar} disabled={!data || gravar.isPending}>Finalizar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Cancelar, sempre com o motivo. */
export function CancelarAtendimento({ servico, fechar }: { servico: any | null; fechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const gravar = useUpdateService();
  useEffect(() => { if (servico) setMotivo(''); }, [servico]);
  return (
    <Dialog open={!!servico} onOpenChange={(v) => { if (!v) fechar(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Cancelar atendimento</DialogTitle><DialogDescription>{servico?.producers?.name}. O motivo fica no histórico do produtor.</DialogDescription></DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="painel-motivo">Motivo</Label>
          <Textarea id="painel-motivo" rows={3} className="resize-none" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: produtor desistiu, cadastro repetido" />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={fechar}>Voltar</Button>
          <Button variant="destructive" disabled={!motivo.trim() || gravar.isPending}
            onClick={() => gravar.mutate({ id: servico.id, status: 'cancelled', cancellation_reason: motivo.trim() }, { onSuccess: fechar })}>Cancelar atendimento</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
