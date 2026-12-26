import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Loader2, Paperclip, Search } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useDamsLista, useGravarPagamento, type FormaDePagamento, type ItemDam } from '@/hooks/useDams';
import { abrirComprovante, erroNoArquivo, TIPOS_DE_COMPROVANTE } from '@/lib/comprovantes';
import { dataCurta, diaDeHoje, erroNaData, lerValor, mascaraValor, numero, dinheiro } from '@/lib/dams';
import { cn } from '@/lib/utils';

export interface PedidoDePagamento {
  /** Sem atendimento, a janela começa pela busca do produtor. */
  item?: ItemDam;
  /** 'corrigir' = já está pago; 'confirmar' = o Coordenador informou. */
  modo: 'novo' | 'corrigir' | 'confirmar';
  forma?: FormaDePagamento;
  /** Coordenador: aqui só registra o do posto. A DAM ele informa em Editar. */
  soPosto?: boolean;
  /** Aberta de dentro da ficha: não oferece o atalho para ela. */
  naFicha?: boolean;
}
const TITULO = { novo: 'Registrar pagamento', corrigir: 'Pagamento registrado', confirmar: 'Confirmar pagamento' };
const descricao = (i: ItemDam) => [i.tipo, i.lugar].filter(Boolean).join(', ');

function EscolherAtendimento({ escolher }: { escolher: (i: ItemDam) => void }) {
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState('');
  useEffect(() => { const t = setTimeout(() => setBusca(texto), 300); return () => clearTimeout(t); }, [texto]);
  const { itens, total, isError, isPending, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useDamsLista('registrar', { busca });
  return (
    <div className="min-w-0 space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nome ou CPF de quem pagou" aria-label="Buscar o produtor" className="h-12 pl-10 text-base" />
      </div>
      {isPending && !isError && <p className="py-6 text-center text-muted-foreground" role="status">Carregando…</p>}
      {isError && <div role="alert" className="py-4 text-center"><p>Não foi possível buscar.</p><Button variant="outline" className="mt-2 h-11" onClick={() => refetch()}>Tentar de novo</Button></div>}
      {!isPending && !isError && !total && <p className="py-6 text-center text-muted-foreground">Ninguém encontrado. Quem já pagou não aparece aqui.</p>}
      <ul className="max-h-[46dvh] divide-y overflow-y-auto rounded-xl border empty:hidden">
        {itens.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => escolher(i)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-muted">
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{i.produtor ?? 'Sem nome'}</span><span className="block truncate text-sm text-muted-foreground">{descricao(i)}</span></span>
              <span className="shrink-0 text-right text-sm">{i.dam_valor ? <span className="block font-semibold tabular-nums">{dinheiro(i.dam_valor)}</span> : null}<span className="block text-muted-foreground">{i.status === 'completed' ? 'Já feito' : `Pediu em ${dataCurta(i.pedido_em)}`}</span></span>
            </button>
          </li>
        ))}
        {hasNextPage && <li><Button variant="ghost" className="h-12 w-full" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>Mostrar mais</Button></li>}
      </ul>
    </div>
  );
}

/** Uma janela só para registrar, confirmar e corrigir um pagamento, por DAM ou direto no posto. */
export function JanelaPagamento({ pedido, fechar, aoReceber }: { pedido: PedidoDePagamento | null; fechar: () => void; /** Uma DAM acabou de entrar no recebido. */ aoReceber?: (valor: number, dia: string) => void }) {
  const { toast } = useToast();
  const { registrar, desfazer } = useGravarPagamento();
  const [item, setItem] = useState<ItemDam | null>(null);
  const [forma, setForma] = useState<FormaDePagamento>('dam');
  const [valor, setValor] = useState(''), [data, setData] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null), [previa, setPrevia] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false), [tentou, setTentou] = useState(false), [perguntando, setPerguntando] = useState(false);
  const campoArquivo = useRef<HTMLInputElement>(null);
  const modo = pedido?.modo ?? 'novo';

  const abrir = (i: ItemDam | null, f: FormaDePagamento) => {
    setItem(i); setForma(f); setArquivo(null); setTentou(false);
    const v = modo === 'novo' ? (f === 'dam' ? i?.dam_valor : null) : i?.valor;
    setValor(v ? numero(v) : '');
    setData(modo === 'novo' ? diaDeHoje() : i?.dia ?? '');
  };
  useEffect(() => { if (pedido) abrir(pedido.item ?? null, pedido.forma ?? 'dam'); }, [pedido]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!arquivo?.type.startsWith('image/')) { setPrevia(null); return; }
    const url = URL.createObjectURL(arquivo); setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  const guardado = item && modo !== 'novo' ? (forma === 'posto' ? item.posto_comprovante : item.comprovante) : null;
  const erroData = erroNaData(data), erroValor = lerValor(valor) > 0 ? null : 'Informe o valor pago.';
  const semAnotacao = modo !== 'novo' && forma === 'posto' && !item?.dia;

  const escolherArquivo = (f: File | undefined) => {
    if (!f) return;
    const erro = erroNoArquivo(f);
    if (erro) toast({ title: 'Arquivo não aceito', description: erro, variant: 'destructive' }); else setArquivo(f);
  };
  const ver = async () => {
    if (!guardado) return;
    if (forma === 'dam') { window.open(guardado, '_blank', 'noopener'); return; }
    try { await abrirComprovante(guardado); } catch (e) { toast({ title: (e as Error).message, variant: 'destructive' }); }
  };
  const salvar = async () => {
    setTentou(true);
    if (!item || salvando || erroData || erroValor) return;
    setSalvando(true);
    try { await registrar({ id: item.id, forma, valor: lerValor(valor), data, arquivo }); fechar(); if (forma === 'dam' && modo !== 'corrigir') aoReceber?.(lerValor(valor), data); }
    catch (e) { if (/comprovante/i.test((e as Error).message ?? '')) toast({ title: 'Não salvo', description: (e as Error).message, variant: 'destructive' }); }
    finally { setSalvando(false); }
  };
  const tirar = async () => {
    if (!item) return;
    setSalvando(true);
    try { await desfazer(item.id, forma, modo === 'confirmar'); fechar(); } catch { /* o aviso já apareceu */ } finally { setSalvando(false); }
  };

  return (
    <>
      <Dialog open={!!pedido} onOpenChange={(o) => { if (!o && !salvando) fechar(); }}>
        <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{TITULO[modo]}</DialogTitle>
            <DialogDescription className="text-[15px]">{item ? <><strong className="text-foreground">{item.produtor ?? 'Sem nome'}</strong>, {descricao(item)}</> : 'De quem é o pagamento?'}</DialogDescription>
          </DialogHeader>
          {!item ? pedido && !pedido.item && <EscolherAtendimento escolher={(i) => abrir(i, forma)} /> : (
            <form className="min-w-0 space-y-4" onSubmit={(e) => { e.preventDefault(); salvar(); }} noValidate>
              {modo === 'novo' && !pedido?.soPosto && (
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium">Como foi pago?</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {([['dam', 'Por DAM'], ['posto', 'Direto no posto']] as const).map(([f, rotulo]) => (
                      <button key={f} type="button" aria-pressed={forma === f} onClick={() => { setForma(f); setValor(f === 'dam' && item.dam_valor ? numero(item.dam_valor) : ''); }}
                        className={cn('min-h-12 rounded-lg border-2 px-3 font-semibold transition-colors active:scale-[.98]', forma === f ? 'border-primary bg-primary/10 text-primary' : 'border-input hover:border-primary/40')}>{rotulo}</button>
                    ))}
                  </div>
                </fieldset>
              )}
              {forma === 'posto' && <p className="text-sm text-muted-foreground">Combustível pago no posto. Neste caso não é emitida DAM e o valor não entra no recebido.{semAnotacao && ' O dia e o valor deste não foram anotados. Se souber, preencha.'}{pedido?.soPosto && ' Fica em revisão até o Diretor, o Supervisor ou o Secretário confirmar.'}</p>}

              <div>
                <input ref={campoArquivo} type="file" accept={TIPOS_DE_COMPROVANTE.join(',')} className="sr-only" tabIndex={-1} aria-label="Comprovante" onChange={(e) => { escolherArquivo(e.target.files?.[0]); e.target.value = ''; }} />
                {arquivo || guardado ? (
                  <div className="flex items-center gap-4 rounded-xl bg-muted p-3">
                    {previa ? <img src={previa} alt="Foto do comprovante" className="h-24 w-20 rounded object-cover shadow-sm" /> : <Paperclip className="mx-3 h-6 w-6 shrink-0 text-primary" aria-hidden />}
                    <div className="min-w-0">
                      <p className="font-semibold">Comprovante anexado</p>
                      {arquivo && <p className="truncate text-sm text-muted-foreground">{arquivo.name}</p>}
                      <div className="flex gap-4">
                        {!arquivo && guardado && <button type="button" onClick={ver} className="min-h-11 font-semibold text-primary underline-offset-4 hover:underline">Ver</button>}
                        <button type="button" onClick={() => campoArquivo.current?.click()} className="min-h-11 font-semibold text-primary underline-offset-4 hover:underline">Trocar</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <Button type="button" variant="outline" className="h-14 w-full border-dashed text-base" onClick={() => campoArquivo.current?.click()}><Camera className="mr-2 h-5 w-5" />Anexar foto ou PDF</Button>
                )}
                {forma === 'posto' && !arquivo && !guardado && <p className="mt-1 text-sm text-muted-foreground">Não tem o comprovante? Pode salvar sem ele.</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="pagamento-valor">Valor pago (R$)</Label>
                  <Input id="pagamento-valor" inputMode="numeric" autoComplete="off" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} placeholder="0,00" className="mt-1 h-12 text-base tabular-nums" aria-invalid={tentou && !!erroValor} />
                  {tentou && erroValor && <p className="mt-1 text-sm text-destructive">{erroValor}</p>}</div>
                <div><Label htmlFor="pagamento-data">Pago em</Label>
                  <Input id="pagamento-data" type="date" min="2020-01-01" max={diaDeHoje()} value={data} onChange={(e) => setData(e.target.value)} className="mt-1 h-12 text-base" aria-invalid={tentou && !!erroData} />
                  {(tentou || (modo !== 'novo' && !semAnotacao)) && erroData && <p className="mt-1 text-sm text-destructive">{erroData}</p>}</div>
              </div>

              <div className="space-y-1 pt-1">
                <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={salvando}>
                  {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{salvando ? 'Salvando' : modo === 'confirmar' ? 'Confirmar pagamento' : modo === 'corrigir' ? 'Salvar correção' : 'Salvar pagamento'}
                </Button>
                <div className="flex flex-wrap justify-between gap-x-2">
                  {modo === 'novo'
                    ? !pedido?.item && <Button type="button" variant="ghost" className="h-11 px-2" onClick={() => setItem(null)}>Escolher outra pessoa</Button>
                    : <Button type="button" variant="ghost" className="h-11 px-2 text-destructive hover:text-destructive" disabled={salvando} onClick={() => setPerguntando(true)}>{modo === 'confirmar' ? 'Não foi pago' : 'Desfazer pagamento'}</Button>}
                  {!pedido?.naFicha && <Button asChild variant="ghost" className="h-11 px-2 text-primary"><Link to={`/services?detail=${item.id}`} onClick={fechar}>Ver atendimento</Link></Button>}
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={perguntando} onOpenChange={setPerguntando} variant="destructive"
        title={modo === 'confirmar' ? 'Não foi pago?' : 'Desfazer este pagamento?'}
        description={`O atendimento de ${item?.produtor ?? 'este produtor'} volta a ficar sem pagamento, e ${forma === 'posto' ? 'o valor, ' : ''}a data e o comprovante saem dele. Para voltar atrás, será preciso registrar de novo.`}
        confirmLabel={modo === 'confirmar' ? 'Devolver ao Coordenador' : 'Desfazer pagamento'} cancelLabel="Voltar" onConfirm={tirar} />
    </>
  );
}
