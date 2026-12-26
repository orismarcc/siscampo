import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateSettlement, useDeleteSettlement, useUpdateSettlement } from '@/hooks/useSupabaseData';
import type { Lugar } from '@/lib/assentamentos';
import { normalizeText } from '@/lib/text';

/** Cadastra um lugar ou muda o nome dele. Excluir só aparece quando não há nada ligado ao lugar. */
export function Cadastro({ lugar, lugares, fechar, excluido }: { lugar: Lugar | null; lugares: Lugar[]; fechar: () => void; excluido: () => void }) {
  const { canDelete } = useAuth(), [nome, setNome] = useState(lugar?.nome ?? ''), [erro, setErro] = useState(''), [confirmar, setConfirmar] = useState(false);
  const criar = useCreateSettlement(), mudar = useUpdateSettlement(), excluir = useDeleteSettlement();
  const gravando = criar.isPending || mudar.isPending || excluir.isPending;

  const salvar = async () => {
    const n = nome.trim().replace(/\s+/g, ' ');
    if (n.length < 2) return setErro('Escreva o nome do lugar.');
    if (n.length > 100) return setErro('Use no máximo 100 letras.');
    if (lugares.some((l) => l.id !== lugar?.id && normalizeText(l.nome) === normalizeText(n))) return setErro('Já existe um lugar com esse nome.');
    if (n === lugar?.nome) return fechar();
    try { await (lugar ? mudar.mutateAsync({ id: lugar.id, name: n }) : criar.mutateAsync({ name: n })); fechar(); } catch { /* o aviso já apareceu; a janela fica aberta */ }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !gravando) fechar(); }}>
      <DialogContent className="ass sm:max-w-md">
        <DialogHeader><DialogTitle>{lugar ? 'Editar assentamento' : 'Cadastrar assentamento'}</DialogTitle><DialogDescription>{lugar ? 'O nome novo aparece em todo o sistema.' : 'Só o nome é necessário.'}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!gravando) void salvar(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="nome-lugar">Nome</Label>
            <Input id="nome-lugar" value={nome} autoComplete="off" onChange={(e) => { setNome(e.target.value); setErro(''); }} aria-invalid={!!erro} aria-describedby={erro ? 'erro-lugar' : undefined} className="h-12 text-base" />
            {erro && <p id="erro-lugar" role="alert" className="text-sm font-medium text-destructive">{erro}</p>}
          </div>
          <Button type="submit" className="vivo-tecla h-12 w-full text-base" disabled={gravando}>{(criar.isPending || mudar.isPending) && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}{lugar ? 'Salvar' : 'Cadastrar'}</Button>
        </form>
        {lugar && canDelete && (lugar.em_uso
          ? <p className="text-sm text-foreground/75">Para excluir, o lugar precisa estar vazio: sem produtores, atendimentos nem entregas.</p>
          : <Button variant="outline" className="vivo-tecla h-12 border-destructive/50 text-base text-destructive hover:text-destructive" disabled={gravando} onClick={() => setConfirmar(true)}><Trash2 aria-hidden className="mr-2 h-5 w-5" />Excluir este lugar</Button>)}
        {lugar && <ConfirmDialog open={confirmar} onOpenChange={setConfirmar} title={`Excluir ${lugar.nome}?`} confirmLabel="Excluir" variant="destructive"
          description={`${lugar.glebas.length ? `${lugar.glebas.length === 1 ? 'A gleba dele também é excluída' : `As ${lugar.glebas.length} glebas dele também são excluídas`}. ` : ''}Não dá para desfazer.`}
          onConfirm={async () => { try { await excluir.mutateAsync(lugar.id); excluido(); } catch { /* o aviso já apareceu */ } }} />}
      </DialogContent>
    </Dialog>
  );
}
