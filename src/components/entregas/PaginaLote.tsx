import { useEffect, useState } from 'react';
import { Boxes, ClipboardList, FileText, Pencil, Plus, Search, Users } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Casas, NumeroVivo } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { listarEntregas, useDentroDoLote, useListaEntregas } from '@/hooks/useEntregas';
import { buscarProdutores } from '@/hooks/useProdutoresPagina';
import { useDeleteDeliveryLot } from '@/hooks/useSupabaseData';
import { inteiro } from '@/lib/analises';
import { dataCurta } from '@/lib/dams';
import { friendlyDbError } from '@/lib/dbErrors';
import { NOME_DA_SITUACAO, chegouDepois, comNome, gente, oQue, quantos, situacaoDoLote, type ItemEntrega, type Lote } from '@/lib/entregas';
import { downloadVCard } from '@/lib/vcard';
import { Linha } from './Lista';
import { Estoque, Foto, Selo } from './Lotes';
import { DivisaoDoLote, ParaOndeFoi, QuantoCadaUm, SaidaDoLote, type Ir } from './Metricas';
import { Acao, Dados, Falhou, TECLA } from './Pecas';

const PARTE = 12;
const Numero = ({ nome, n, u, verde }: { nome: string; n: string; u: string; verde?: boolean }) => <p className="px-4 py-3"><span className="block text-[15px]">{nome}</span><b className={`block text-[25px] leading-tight tracking-tight ${verde ? 'text-primary' : ''}`}><NumeroVivo texto={n} /></b><span className="block text-[15px] leading-tight">{u}</span></p>;

/** Quem está no lote, separado por assentamento. Vem em partes; a busca é no banco. */
function Pessoas({ l, abrir }: { l: Lote; abrir: (id: string) => void }) {
  const falta = l.esperam > 0, [texto, setTexto] = useState(''), [busca, setBusca] = useState(''), [limite, setLimite] = useState(PARTE), [so, setSo] = useState(falta && l.receberam > 0 ? 'falta' : '');
  useEffect(() => { if (texto.trim() === busca) return; const t = setTimeout(() => { setBusca(texto.trim()); setLimite(PARTE); }, texto.trim() ? 250 : 0); return () => clearTimeout(t); }, [texto, busca]);
  const { data, isError, refetch, isPlaceholderData } = useListaEntregas({ lote: l.id, busca, situacao: so, ordem: 'lugar' }, limite);
  const grupos: { nome: string; itens: ItemEntrega[] }[] = [];
  data?.itens.forEach((e) => { const nome = e.lugar ?? 'Sem assentamento', g = grupos[grupos.length - 1]; if (g?.nome === nome) g.itens.push(e); else grupos.push({ nome, itens: [e] }); });
  return (
    <Bloco icone={Users} titulo={falta ? (l.receberam > 0 ? 'Quem está no lote' : 'Quem falta receber') : 'Quem recebeu'} legenda={data ? gente(data.pessoas) : undefined} corpo="!p-0">
      <div className="space-y-2.5 p-3.5">
        <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input type="search" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar neste lote" aria-label="Buscar neste lote" className="h-12 pl-11 text-base" /></div>
        {falta && l.receberam > 0 && <div className="flex flex-wrap gap-2">{[['falta', 'Falta receber'], ['entregue', 'Já recebeu'], ['', 'Todos']].map(([v, nome]) => <button key={v} type="button" aria-pressed={so === v} className={`${TECLA} !min-h-11 !px-3.5 aria-pressed:border-primary aria-pressed:text-primary`} onClick={() => { setSo(v); setLimite(PARTE); }}>{nome}</button>)}</div>}
      </div>
      {isError && !data ? <div className="p-3.5"><Falhou texto="Não foi possível carregar as pessoas." tentar={() => void refetch()} /></div>
        : !data ? <div className="space-y-2 p-3.5">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-16 rounded-xl" />)}</div>
        : !data.itens.length ? <p className="border-t p-5 text-center">{busca ? `Ninguém com "${busca}" neste lote.` : 'Ninguém aqui ainda.'}</p>
        : <div aria-busy={isPlaceholderData} className={`border-t transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>{grupos.map((g) => <section key={g.nome} className="ent-grupo"><h3>{g.nome}</h3><ul className="[&>li+li]:border-t">{g.itens.map((e) => <li key={e.id}><Linha e={e} abrir={abrir} /></li>)}</ul></section>)}</div>}
      {data && data.itens.length < data.total && <div className="border-t p-3.5"><button type="button" className={`${TECLA} w-full`} disabled={isPlaceholderData} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {inteiro(data.total - data.itens.length)})</button></div>}
    </Bloco>
  );
}

export function PaginaLote({ l, fotos, ir, abrir, entregar, editar, sair }: { l: Lote; fotos?: Record<string, string>; ir: Ir; abrir: (id: string) => void; entregar: () => void; editar: () => void; sair: () => void }) {
  const { toast } = useToast(), { canDelete } = useAuth(), dentro = useDentroDoLote(l.id), excluir = useDeleteDeliveryLot(), [fazendo, setFazendo] = useState<string | null>(null), [apagar, setApagar] = useState(false);
  const s = situacaoDoLote(l), u = (n: number) => oQue(l.unidade, l.tipo, n), vazio = !l.entregue && !l.reservado;
  // Papel e contatos precisam de todo mundo: aqui a lista vem inteira, só na hora do pedido.
  const fazer = (nome: string, f: (itens: ItemEntrega[]) => Promise<void>) => async () => {
    setFazendo(nome);
    try { await f((await listarEntregas({ lote: l.id, ordem: 'lugar' }, null)).itens); } catch (e) { toast({ title: 'Não deu certo', description: friendlyDbError(e), variant: 'destructive' }); } finally { setFazendo(null); }
  };
  const imprimir = fazer('lista', async (itens) => { await (await import('@/lib/lotePdf')).baixarPdfDoLote(l, itens); });
  const termos = fazer('termos', async (itens) => {
    const sem = itens.filter((x) => !x.termo);
    if (!sem.length) { toast({ title: 'Todos já têm termo anexado' }); return; }
    const cadastro = new Map((await buscarProdutores([...new Set(sem.map((x) => x.produtor_id))])).map((p) => [p.id, p]));
    (await import('@/lib/termoEntregaPdf')).baixarTermosPdf(sem.map((x) => ({ objeto: l.termo_objeto!, quantidade: x.q, unidade: l.unidade, produtor: x.produtor, cpf: cadastro.get(x.produtor_id)?.cpf })), l.nome);
    toast({ title: gente(sem.length, 'termo gerado', 'termos gerados'), description: 'Um arquivo só, com um termo para cada pessoa.' });
  });
  const contatos = fazer('contatos', async (itens) => {
    const prefixo = (l.tipo ?? '').trim().toUpperCase(), nome = l.nome.replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-') || 'lote';
    const r = downloadVCard((await buscarProdutores([...new Set(itens.map((x) => x.produtor_id))])).map((p) => ({ name: prefixo ? `${prefixo} - ${p.name}` : p.name, phone: p.phone })), `contatos-${nome}.vcf`);
    if (!r.exported) toast({ title: 'Ninguém deste lote tem celular válido', variant: 'destructive' });
    else toast({ title: gente(r.exported, 'contato exportado', 'contatos exportados'), description: `${r.skipped ? `${gente(r.skipped)} sem celular válido. ` : ''}Abra o arquivo no celular para salvar os contatos.` });
  });
  return (
    <div className="space-y-4">
      <section className="ent-lista">
        <Foto tipo={l.tipo} caminho={l.foto} fotos={fotos} className="h-32 sm:h-44" />
        <div className="space-y-3 p-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="min-w-0 flex-[1_1_240px]"><h1 className="text-balance break-words text-2xl font-bold leading-tight tracking-tight sm:text-[28px]">{l.nome}</h1><p className="mt-1 flex flex-wrap items-center gap-2.5"><Selo tom={s}>{NOME_DA_SITUACAO[s]}</Selo>{l.tipo}</p></div>
            <div className="flex w-full flex-wrap gap-2.5 sm:w-auto [&>*]:flex-auto"><button type="button" className={TECLA} onClick={editar}><Pencil aria-hidden className="h-5 w-5" />Editar lote</button><button type="button" className={`${TECLA} border-primary bg-primary text-primary-foreground`} disabled={l.restante <= 0} onClick={entregar}><Plus aria-hidden className="h-5 w-5" />Entregar deste lote</button></div>
          </div>
          <Estoque l={l} />
        </div>
        <Casas className="!rounded-none !border-x-0 !border-b-0 [&>*]:!flex-[1_1_128px]">
          <Numero nome="Total do lote" n={quantos(l.inicial)} u={u(l.inicial)} /><Numero nome="Entregue" n={quantos(l.entregue)} u={u(l.entregue)} verde />{l.reservado > 0 && <Numero nome="Reservado" n={quantos(l.reservado)} u={u(l.reservado)} />}
          <Numero nome={s === 'sobra' || s === 'tudo' ? 'Sobrou' : 'Disponível'} n={quantos(l.restante)} u={u(l.restante)} /><Numero nome="Receberam" n={inteiro(l.receberam)} u={l.receberam === 1 ? 'pessoa' : 'pessoas'} />
        </Casas>
      </section>

      <div className="grid items-start gap-4 min-[1000px]:grid-cols-[minmax(0,1fr)_340px]">
        <Pessoas key={l.id} l={l} abrir={abrir} />
        <div className="grid gap-4">
          <Bloco icone={ClipboardList} titulo="O que fazer com o lote" corpo="!py-1">
            <Acao espera={fazendo === 'lista'} detalhe="PDF por assentamento, com espaço para assinar" onClick={() => void imprimir()}>Imprimir a lista</Acao>
            {l.usa_termo && l.termo_objeto && <Acao espera={fazendo === 'termos'} detalhe="Um para cada pessoa sem termo anexado" onClick={() => void termos()}>Gerar os termos</Acao>}
            <Acao espera={fazendo === 'contatos'} detalhe="Para montar um grupo no WhatsApp" onClick={() => void contatos()}>Exportar contatos</Acao>
            {canDelete && vazio && <Acao espera={excluir.isPending} onClick={() => setApagar(true)}>Excluir o lote</Acao>}
          </Bloco>
          <Bloco icone={Boxes} titulo="Dados do lote" corpo="!py-1.5">
            <Dados l={[['Fornecedor', l.fornecedor ?? 'Não informado'], ['Chegou em', l.chegou ? dataCurta(l.chegou) : 'Não informado'], ['Responsável técnico', l.tecnico ?? 'Não informado'], ['Termo', l.usa_termo ? 'Modelo padrão' : 'Sem modelo'], ['Observações', l.notas]]} />
            {chegouDepois(l) && <p className="ent-nota mb-2 !mt-2">A primeira entrega foi em {dataCurta(l.primeira)}, antes da data de chegada. Confira a data em "Editar lote".</p>}
          </Bloco>
        </div>
      </div>

      {l.entregue > 0 && <section aria-labelledby="ent-numeros"><h2 id="ent-numeros" className="mb-3 mt-6 flex items-center gap-2 text-[21px] font-bold tracking-tight"><FileText aria-hidden className="h-5 w-5 text-primary" />Os números deste lote</h2>
        {dentro.isError && !dentro.data ? <Falhou texto="Não foi possível carregar os números." tentar={() => void dentro.refetch()} /> : !dentro.data ? <Skeleton className="h-72 rounded-2xl" /> : (
          <div className="ent-g">
            <SaidaDoLote l={l} dias={dentro.data.dias} />
            <DivisaoDoLote l={l} ver={() => ir({ aba: 'lista', do: l.id, situacao: 'entregue', ordem: 'maiores' })} />
            <QuantoCadaUm l={l} d={dentro.data} />
            <ParaOndeFoi l={l} d={dentro.data} ver={(lugar) => ir({ aba: 'lista', do: l.id, situacao: 'entregue', assentamento: lugar })} />
          </div>)}
      </section>}
      <ConfirmDialog open={apagar} onOpenChange={setApagar} title={`Excluir o lote ${l.nome}?`} description={`Ele tem ${comNome(l.inicial, l.unidade, l.tipo)} e nenhuma entrega. Não dá para desfazer.`} confirmLabel="Excluir" variant="destructive" onConfirm={async () => { try { await excluir.mutateAsync(l.id); sair(); } catch { /* o aviso já apareceu */ } }} />
    </div>
  );
}
