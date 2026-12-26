import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FileText, History, MessageCircle, Pencil, Trash2, User } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, NumeroVivo } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useListaEntregas, useMarcarEntregue, type EntregaAberta } from '@/hooks/useEntregas';
import { buscarProdutores } from '@/hooks/useProdutoresPagina';
import { useDeleteDelivery, type TermoEntrega } from '@/hooks/useSupabaseData';
import { dataCurta, diaDeHoje } from '@/lib/dams';
import { friendlyDbError } from '@/lib/dbErrors';
import { oQue, quantos } from '@/lib/entregas';
import { openWhatsApp } from '@/lib/phone';
import { diaLocal } from '@/lib/produtores';
import { toBrazilE164 } from '@/lib/vcard';
import { Linha } from './Lista';
import { Foto, Selo } from './Lotes';
import { Acao, Dados, TECLA } from './Pecas';
import { TermoEntregaDialog } from './TermoEntregaDialog';

function Marcar({ id, nome, fechar }: { id: string; nome: string; fechar: () => void }) {
  const hoje = diaDeHoje(), [dia, setDia] = useState(hoje), marcar = useMarcarEntregue(), serve = !!dia && dia <= hoje && dia >= '2000-01-01';
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !marcar.isPending) fechar(); }}>
      <DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>Marcar como entregue</DialogTitle><DialogDescription>Entrega de {nome}.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (!serve || marcar.isPending) return; try { await marcar.mutateAsync({ id, dia }); fechar(); } catch { /* o aviso já apareceu */ } }}>
          <div className="space-y-1.5"><Label htmlFor="ent-dia">Dia da entrega</Label><Input id="ent-dia" type="date" max={hoje} value={dia} onChange={(e) => setDia(e.target.value)} className="h-12 text-base" />{!serve && <p role="alert" className="text-sm font-medium text-destructive">Escolha um dia até hoje.</p>}</div>
          <button type="submit" disabled={!serve || marcar.isPending} className={`${TECLA} w-full border-primary bg-primary text-primary-foreground`}>{marcar.isPending ? 'Salvando' : 'Confirmar entrega'}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PaginaEntrega({ e, termos, fotos, abrir, editar, sair }: { e: EntregaAberta; termos: TermoEntrega[]; fotos?: Record<string, string>; abrir: (id: string) => void; editar: () => void; sair: () => void }) {
  const nav = useNavigate(), { toast } = useToast(), { canDelete } = useAuth(), excluir = useDeleteDelivery(), [janela, setJanela] = useState<'marcar' | 'termo' | 'excluir' | null>(null), [gerando, setGerando] = useState(false);
  const feita = e.status === 'completed', nome = e.producers?.name ?? 'Produtor', tipo = e.demand_types?.name ?? null, itens = e.delivery_items, fone = e.producers?.phone, temZap = !!toBrazilE164(fone);
  const outras = useListaEntregas({ produtor: e.producer_id }, 20), resto = outras.data?.itens.filter((x) => x.id !== e.id) ?? [], q = itens.length ? itens.reduce((s, i) => s + Number(i.quantity), 0) : Number(e.quantity);
  const marcada = [...new Set([e.delivery_date_start, e.delivery_date_end].filter(Boolean).map((d) => dataCurta(d)))].join(' a '), comModelo = itens.filter((i) => i.delivery_lots?.usa_termo_padrao && i.delivery_lots.termo_objeto);
  const gerar = async () => {
    setGerando(true);
    try {
      const [p] = await buscarProdutores([e.producer_id]), { baixarTermoPdf } = await import('@/lib/termoEntregaPdf');
      comModelo.forEach((i) => baixarTermoPdf({ objeto: i.delivery_lots!.termo_objeto!, quantidade: Number(i.quantity), unidade: i.delivery_lots!.unit, produtor: nome, cpf: p?.cpf ?? null }));
    } catch (x) { toast({ title: 'O termo não foi gerado', description: friendlyDbError(x), variant: 'destructive' }); } finally { setGerando(false); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="min-w-0 flex-[1_1_260px] text-balance break-words text-2xl font-bold leading-tight tracking-tight sm:text-[28px]">{nome}</h1>
        <div className="flex w-full flex-wrap gap-2.5 sm:w-auto [&>*]:flex-auto"><button type="button" className={TECLA} onClick={editar}><Pencil aria-hidden className="h-5 w-5" />Editar</button>{!feita && <button type="button" className={`${TECLA} border-primary bg-primary text-primary-foreground`} onClick={() => setJanela('marcar')}><Check aria-hidden className="h-5 w-5" />Marcar como entregue</button>}</div>
      </div>
      <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
        <section className="ent-lista">
          <Foto tipo={tipo} caminho={e.demand_types?.foto_path ?? null} fotos={fotos} className="h-36" />
          <div className="px-4 pb-1 pt-3.5 sm:px-5">
            <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 break-words text-[19px] font-bold leading-tight">{tipo ?? 'Entrega'}</h2><Selo tom={feita ? 'feita' : 'falta'}>{feita ? 'Entregue' : 'Falta entregar'}</Selo></div>
            <p className="mb-1.5 mt-1 flex items-baseline gap-2.5"><NumeroVivo texto={quantos(q)} className="text-[38px] font-extrabold tracking-tight text-primary" />{oQue(itens[0]?.delivery_lots?.unit, tipo, q)}</p>
            <Dados l={[...(itens.length ? itens.map((i): [string, string] => [itens.length > 1 ? `Lote ${i.delivery_lots?.name}` : 'Lote', itens.length > 1 ? quantos(Number(i.quantity)) : i.delivery_lots?.name ?? '-']) : [['Lote', 'Sem lote'] as [string, string]]), ['Assentamento', e.settlements?.name ?? e.producers?.settlements?.name ?? 'Não informado'], ['Entregue em', feita && dataCurta(diaLocal(e.completed_at ?? e.created_at))], ['Marcada para', marcada || (!feita && 'Sem data')], ['Cadastrada por', e.creator?.name], ['Observações', e.notes]]} />
          </div>
          <div className="ent-pe"><button type="button" className="ent-link" onClick={() => nav(`/producers?produtor=${e.producer_id}`)}><User aria-hidden className="h-5 w-5" />Ver ficha do produtor</button></div>
        </section>
        <div className="grid gap-4">
          <Bloco icone={FileText} titulo="Termo de entrega" legenda={termos.length ? (termos.length === 1 ? '1 arquivo anexado' : `${termos.length} arquivos anexados`) : 'Sem termo anexado'} corpo="!py-1">
            {comModelo.length > 0 && <Acao espera={gerando} onClick={() => void gerar()}>Gerar o termo para assinar</Acao>}
            <Acao onClick={() => setJanela('termo')}>{termos.length ? 'Ver ou anexar termo' : 'Anexar o termo assinado'}</Acao>
          </Bloco>
          <Bloco icone={MessageCircle} titulo="Avisar o produtor" corpo="!py-1">{temZap ? <Acao onClick={() => openWhatsApp(fone!)}>Abrir conversa no WhatsApp</Acao> : <p className="py-3">Sem celular no cadastro.</p>}</Bloco>
          {(resto.length > 0 || outras.isError) && <Bloco icone={History} titulo="Outras entregas desta pessoa" legenda={outras.data ? `${resto.length === 1 ? '1 entrega' : `${outras.data.total - 1} entregas`}` : undefined} corpo="!p-0">{outras.isError ? <p className="p-4">Não foi possível carregar.</p> : <ul className="[&>li+li]:border-t">{resto.map((x) => <li key={x.id}><Linha e={x} fotos={fotos} comFoto titulo="lote" abrir={abrir} /></li>)}</ul>}</Bloco>}
          {canDelete && <button type="button" className={`${TECLA} justify-self-start border-destructive/50 text-destructive`} onClick={() => setJanela('excluir')}><Trash2 aria-hidden className="h-5 w-5" />Excluir esta entrega</button>}
        </div>
      </div>
      {janela === 'marcar' && <Marcar id={e.id} nome={nome} fechar={() => setJanela(null)} />}
      <TermoEntregaDialog open={janela === 'termo'} onOpenChange={(o) => { if (!o) setJanela(null); }} deliveryId={e.id} producerName={nome} demandName={tipo} arquivos={termos} />
      <ConfirmDialog open={janela === 'excluir'} onOpenChange={(o) => { if (!o) setJanela(null); }} title={`Excluir a entrega de ${nome}?`} description={`${itens.length ? 'A quantidade volta para o lote. ' : ''}${termos.length ? 'O termo anexado sai junto. ' : ''}Não dá para desfazer.`} confirmLabel="Excluir" variant="destructive" onConfirm={async () => { try { await excluir.mutateAsync(e.id); sair(); } catch { /* o aviso já apareceu */ } }} />
    </div>
  );
}
