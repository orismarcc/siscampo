import { useMemo, useState, type ReactNode } from 'react';
import { MapPin, Merge, MessageCircle, Navigation, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ProducerPropertiesSection } from '@/components/ProducerPropertiesSection';
import { UnificarProdutorDialog } from '@/components/UnificarProdutorDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, NumeroVivo } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useExcluirProdutores, useFichaDoProdutor } from '@/hooks/useProdutores';
import { useDeliveriesByProducer, useServicesByProducer } from '@/hooks/useSupabaseData';
import { inteiro } from '@/lib/analises';
import { iniciais } from '@/lib/colaboradores';
import { valorDamArrecadado, valorRestituido } from '@/lib/damUtils';
import { dataCurta, dinheiro } from '@/lib/dams';
import { documentLabel, isValidDocument } from '@/lib/documents';
import { whatsAppUrl } from '@/lib/phone';
import { damAPagar, destinos, diaLocal, historico } from '@/lib/produtores';
import { cn } from '@/lib/utils';
import { Historico } from './Historico';

const TECLA = 'vivo-tecla inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] bg-card px-3 text-[15px] font-semibold disabled:opacity-50';
const Titulo = ({ children }: { children: ReactNode }) => <h3 className="mb-2 mt-6 text-[18px] font-bold">{children}</h3>;
const Numero = ({ n, nome }: { n: number; nome: string }) => <p className="px-3 py-2.5"><b className="block text-[25px] leading-tight tracking-tight"><NumeroVivo texto={inteiro(n)} /></b><span className="block text-[15px] leading-tight">{nome}</span></p>;
export type Foco = 'mapa' | 'caf' | 'distribui';

/** Tudo de um produtor: falar com ele, o que falta no cadastro, o histórico com a soma e os dados. */
export function Ficha({ id, editar, pedir, fechar, trocar }: { id: string; editar: (p: any, foco?: Foco) => void; pedir: () => void; fechar: () => void; trocar: (id: string) => void }) {
  const { canDelete, isCoordenador } = useAuth(), { data: p, isError, refetch } = useFichaDoProdutor(id), sv = useServicesByProducer(id), en = useDeliveriesByProducer(id);
  const excluir = useExcluirProdutores(), [janela, setJanela] = useState<'excluir' | 'juntar' | null>(null);
  const servicos = useMemo(() => (sv.data ?? []) as any[], [sv.data]), entregas = useMemo(() => (en.data ?? []) as any[], [en.data]);
  const passos = useMemo(() => historico(servicos, entregas, !isCoordenador), [servicos, entregas, isCoordenador]);
  const contado = !!sv.data && !!en.data, erroHist = (sv.isError || en.isError) && !contado;
  if (isError && !p) return <p role="alert" className="rounded-xl border-[1.5px] p-4">Não foi possível abrir a ficha. Confira a internet. <button type="button" className="min-h-11 font-semibold underline" onClick={() => refetch()}>Tentar de novo</button></p>;
  if (p === null) return <p className="rounded-xl border-[1.5px] border-dashed p-4">Este cadastro não existe mais. Ele pode ter sido juntado com outro ou excluído.</p>;
  if (!p) return <div role="status" aria-label="Abrindo a ficha" className="space-y-3"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-12 rounded-xl" /><Skeleton className="h-40 rounded-xl" /></div>;

  const cpfOk = isValidDocument(p.cpf ?? '');
  const semPonto = p.latitude == null || p.longitude == null, vai = destinos(p.distribui, p.distribui_outro), local = p.location_name || p.locations?.name;
  const aPagar = servicos.filter(damAPagar).length, recebidas = entregas.filter((e) => e.status === 'completed').length;
  const pagou = servicos.reduce((t, s) => t + valorDamArrecadado(s), 0), devolvido = servicos.reduce((t, s) => t + (s.dam_paid ? valorRestituido(s) : 0), 0);
  const dados = ([[documentLabel(p.cpf), p.cpf], ['Telefone', p.phone], ['CAF', p.caf], ['Pago em DAM', !isCoordenador && pagou > 0 && dinheiro(pagou)], ['Devolvido', !isCoordenador && devolvido > 0 && dinheiro(devolvido)], ['Cadastrado em', dataCurta(diaLocal(p.created_at))]] as [string, ReactNode][]).filter(([, v]) => v);
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="pro-ini grande" aria-hidden>{iniciais(p.name)}</span>
        <p className="min-w-0 break-words text-[17px] leading-snug"><b className="block">{p.settlements?.name ?? 'Sem assentamento'}</b>{[p.glebas?.name, local].filter(Boolean).join(', ')}</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-[1.4fr_1fr_1fr]">
        <button type="button" className={cn(TECLA, 'col-span-2 border-primary bg-primary text-primary-foreground sm:col-span-1')} onClick={pedir}><Plus aria-hidden className="h-5 w-5" />Novo pedido</button>
        {p.phone ? <><a className={TECLA} href={whatsAppUrl(p.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden className="h-5 w-5 text-primary" />WhatsApp</a>
          <a className={TECLA} href={`tel:${String(p.phone).replace(/\D/g, '')}`}><Phone aria-hidden className="h-5 w-5 text-primary" />Ligar</a></> : <p className="col-span-2 self-center text-[15px] text-foreground/75">Sem telefone no cadastro.</p>}
      </div>
      {contado && <Casas className="mt-4 [&>*]:!flex-[1_1_104px]">
        <Numero n={servicos.filter((s) => s.status === 'completed').length} nome="finalizados" /><Numero n={servicos.filter((s) => ['pending', 'proximo', 'in_progress'].includes(s.status)).length} nome="esperando" />
        {recebidas > 0 && <Numero n={recebidas} nome={recebidas === 1 ? 'entrega' : 'entregas'} />}<Numero n={aPagar} nome="DAM a pagar" />
      </Casas>}
      {(semPonto || !p.caf || !cpfOk) && <div className="mt-4 grid gap-2 rounded-xl border-[1.5px] border-dashed border-[hsl(38_80%_45%)] p-3">
        {!cpfOk && <div className="flex flex-wrap items-center justify-between gap-2"><b>{documentLabel(p.cpf)} não confere</b><button type="button" className={TECLA} onClick={() => editar(p)}><Pencil aria-hidden className="h-5 w-5 text-primary" />Corrigir</button></div>}
        {semPonto && <div className="flex flex-wrap items-center justify-between gap-2"><b>Sem ponto no mapa</b><button type="button" className={TECLA} onClick={() => editar(p, 'mapa')}><MapPin aria-hidden className="h-5 w-5 text-primary" />Marcar no mapa</button></div>}
        {!p.caf && <div className="flex flex-wrap items-center justify-between gap-2"><b>Sem número do CAF</b><button type="button" className={TECLA} onClick={() => editar(p, 'caf')}><Pencil aria-hidden className="h-5 w-5 text-primary" />Preencher</button></div>}
      </div>}

      <Titulo>Histórico</Titulo>
      <Historico passos={passos} carregando={!contado} erro={erroHist} tentar={() => { void sv.refetch(); void en.refetch(); }} />

      <Titulo>Para onde distribui</Titulo>
      {vai.length ? <ul className="flex flex-wrap gap-2">{vai.map((v) => <li key={v} className="pro-tag" style={{ '--tom': 'var(--tom-verde)' } as React.CSSProperties}>{v}</li>)}</ul>
        : <button type="button" className={TECLA} onClick={() => editar(p, 'distribui')}><Pencil aria-hidden className="h-5 w-5 text-primary" />Informar</button>}

      <Titulo>Dados</Titulo>
      <dl>{dados.map(([t, v]) => <div key={t} className="flex flex-wrap justify-between gap-x-4 border-b py-2.5 last:border-0"><dt className="text-foreground/75">{t}</dt><dd className="break-all font-semibold">{v}</dd></div>)}</dl>
      {!semPonto && <a className={cn(TECLA, 'mt-2 w-full')} href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank" rel="noopener noreferrer"><Navigation aria-hidden className="h-5 w-5 text-primary" />Como chegar</a>}
      <div className="pro-props mt-6"><ProducerPropertiesSection producerId={p.id} principal={{ settlementName: p.settlements?.name, glebaName: p.glebas?.name ?? null, locationName: local, latitude: p.latitude, longitude: p.longitude }} /></div>

      <div className="mt-6 flex flex-wrap gap-2.5 border-t-[1.5px] pt-4 [&>*]:flex-[1_1_140px]">
        <button type="button" className={TECLA} onClick={() => editar(p)}><Pencil aria-hidden className="h-5 w-5" />Editar</button>
        {canDelete && <button type="button" className={TECLA} onClick={() => setJanela('juntar')}><Merge aria-hidden className="h-5 w-5" />Juntar cadastros</button>}
        {canDelete && contado && !passos.length && <button type="button" className={cn(TECLA, 'border-destructive/50 text-destructive')} disabled={excluir.isPending} onClick={() => setJanela('excluir')}><Trash2 aria-hidden className="h-5 w-5" />Excluir</button>}
      </div>
      {canDelete && passos.length > 0 && <p className="mt-3 text-[15px] text-foreground/75">Já tem histórico, por isso não pode ser excluído. Se for cadastro repetido, use Juntar cadastros.</p>}

      <ConfirmDialog open={janela === 'excluir'} onOpenChange={(o) => !o && setJanela(null)} title={`Excluir ${p.name}?`} description="Apaga também as propriedades e as fotos deste cadastro. Não dá para desfazer." confirmLabel="Excluir" variant="destructive"
        onConfirm={() => excluir.mutate([p.id], { onSuccess: fechar })} />
      {janela === 'juntar' && <UnificarProdutorDialog open onOpenChange={(o) => !o && setJanela(null)} atual={{ id: p.id, name: p.name, cpf: p.cpf, phone: p.phone, settlementId: p.settlement_id }} onUnificado={(fica) => { setJanela(null); trocar(fica); }} />}
    </div>
  );
}
