import { useRef, useState } from 'react';
import { Download, Eye, Loader2, Paperclip, Pencil, Trash2 } from 'lucide-react';
import { Janela } from '@/components/analises/Janela';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { TECLA } from '@/components/entregas/Pecas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { abrirArquivoAssociacao, useDispensarItem, useExcluirDocumento } from '@/hooks/useAssociacoes';
import { useToast } from '@/hooks/use-toast';
import { STATUS_ITEM, quandoVence, type Associacao, type DocumentoAssociacao, type SituacaoItem } from '@/lib/associacoes';
import { friendlyDbError } from '@/lib/dbErrors';
import { dataBR } from './comum';
import { Sinal, SiteOficial } from './Pecas';

/** Como está este documento, em uma frase. */
export function comoEsta(s: SituacaoItem) {
  if (s.status === 'dispensado') return `Não se aplica: ${s.dispensa?.motivo ?? ''}`;
  if (!s.documento) return 'Ainda não foi anexado';
  if (s.status === 'sem_validade') return 'Falta informar até quando vale';
  if ((s.status === 'vencido' || s.status === 'vencendo') && s.diasParaVencer !== null) return `${quandoVence(s.diasParaVencer)} (${dataBR(s.documento.data_validade)})`;
  return s.documento.data_validade ? `Vale até ${dataBR(s.documento.data_validade)}` : 'Anexado';
}

/** Um documento da lista (`s`) ou um avulso (`avulso`): o que é, como conseguir, o arquivo e os anteriores. */
export function JanelaDocumento({ a, s, avulso, de, fechar, anexar, editar }: { a: Associacao; s?: SituacaoItem; avulso?: DocumentoAssociacao; de: HTMLElement | null; fechar: () => void; anexar: () => void; editar: (d: DocumentoAssociacao) => void }) {
  const { canDelete } = useAuth(), { toast } = useToast(), dispensar = useDispensarItem(), excluir = useExcluirDocumento(), [motivo, setMotivo] = useState<string | null>(null), [tirar, setTirar] = useState<DocumentoAssociacao | null>(null), ocupado = useRef(false);
  const docs = s ? s.historico : avulso ? [avulso] : [], titulo = s?.item.nome ?? avulso?.titulo ?? 'Documento', gravando = dispensar.isPending || excluir.isPending;
  const abre = (d: DocumentoAssociacao, baixar?: boolean) => { abrirArquivoAssociacao(d.arquivo_path!, baixar ? d.arquivo_nome ?? 'documento' : undefined).catch((e) => toast({ title: 'Não foi possível abrir o arquivo', description: friendlyDbError(e), variant: 'destructive', className: '!pointer-events-auto' })); };
  const marcar = async (m: string | null) => { if (!s || ocupado.current) return; ocupado.current = true; try { await dispensar.mutateAsync({ associacao_id: a.id, item_id: s.item.id, motivo: m }); setMotivo(null); } catch { /* aviso já exibido */ } finally { ocupado.current = false; } };
  const apagar = async () => { const d = tirar; setTirar(null); if (!d || ocupado.current) return; ocupado.current = true; try { await excluir.mutateAsync(d); if (avulso) fechar(); } catch { /* aviso já exibido */ } finally { ocupado.current = false; } };
  return (
    <Janela aberta fechar={() => { if (!gravando) fechar(); }} de={de} titulo={titulo} pe={s && s.status !== 'dispensado' ? <><Button className="vivo-tecla text-base" onClick={anexar}><Paperclip aria-hidden className="mr-2 h-5 w-5" />{docs.length ? 'Anexar um novo' : 'Anexar'}</Button><SiteOficial link={s.item.link_oficial} cnpj={a.cnpj} /></> : undefined}>
      <div className="ass space-y-4">
        <p className="text-[15px] text-foreground/75">{a.nome}</p>
        {s && <p className="flex items-center gap-3"><Sinal s={s.status} /><span className="min-w-0"><strong className="block">{STATUS_ITEM[s.status].rotulo}{!s.item.obrigatorio && ' (opcional)'}</strong><span className="break-words">{comoEsta(s)}</span></span></p>}
        {s?.item.descricao && <p>{s.item.descricao}</p>}
        {s?.item.como_obter && <div className="ass-como"><h3 className="font-bold">Como conseguir</h3><p className="whitespace-pre-wrap">{s.item.como_obter}</p></div>}
        {docs.length > 0 && <section><h3 className="mb-2 text-base font-bold">{docs.length === 1 ? 'Arquivo' : `Arquivos (${docs.length})`}</h3>
          <ul className="ass-lst">{docs.map((d, i) => <li key={d.id} className="p-3.5">
            <p className="break-words font-semibold">{d.titulo}{s && docs.length > 1 && i === 0 && <span className="font-normal text-primary"> (vale este)</span>}</p>
            <p className="text-[15px] text-foreground/75">{[d.numero && `Nº ${d.numero}`, d.data_emissao && `Emitido em ${dataBR(d.data_emissao)}`, d.data_validade && `Vale até ${dataBR(d.data_validade)}`].filter(Boolean).join(', ') || 'Sem datas'}</p>{d.observacao && <p className="break-words text-[15px]">{d.observacao}</p>}
            <div className="mt-2 flex flex-wrap gap-2">{d.arquivo_path && <><button type="button" className={TECLA} onClick={() => abre(d)}><Eye aria-hidden className="h-5 w-5" />Abrir</button><button type="button" className={TECLA} onClick={() => abre(d, true)}><Download aria-hidden className="h-5 w-5" />Baixar</button></>}
              <button type="button" className="ass-ic" aria-label={`Editar ${d.titulo}`} onClick={() => editar(d)}><Pencil aria-hidden className="h-5 w-5" /></button>{canDelete && <button type="button" className="ass-ic !text-destructive" disabled={gravando} aria-label={`Excluir ${d.titulo}`} onClick={() => setTirar(d)}><Trash2 aria-hidden className="h-5 w-5" /></button>}</div>
          </li>)}</ul></section>}
        {s && (s.status === 'dispensado' ? <button type="button" className={TECLA} disabled={gravando} onClick={() => void marcar(null)}>{gravando && <Loader2 aria-hidden className="h-5 w-5 animate-spin" />}Voltar a pedir este documento</button>
          : motivo === null ? <button type="button" className="ent-link" onClick={() => setMotivo('')}>Não se aplica a esta associação</button>
            : <form className="space-y-2 rounded-xl border-[1.5px] p-3.5" onSubmit={(e) => { e.preventDefault(); if (motivo.trim()) void marcar(motivo.trim()); }}><Label htmlFor="ass-motivo" className="text-base font-semibold">Por que não se aplica?</Label><Input id="ass-motivo" autoFocus className="h-12 text-base" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: não tem empregados" /><div className="flex flex-wrap gap-2"><Button type="submit" className="vivo-tecla h-12 text-base" disabled={!motivo.trim() || gravando}>Confirmar</Button><button type="button" className={TECLA} onClick={() => setMotivo(null)}>Cancelar</button></div></form>)}
      </div>
      <ConfirmDialog open={!!tirar} onOpenChange={(o) => { if (!o) setTirar(null); }} title="Excluir documento?" description={`"${tirar?.titulo ?? ''}" e o arquivo serão apagados. Não dá para desfazer.`} confirmLabel="Excluir" variant="destructive" onConfirm={() => void apagar()} />
    </Janela>
  );
}
