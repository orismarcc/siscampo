import { useMemo, useRef, useState } from 'react';
import { Download, MoreHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CartaoDuvida, LinhaDaPlanilha, Soltar } from '@/components/importar/Pecas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Destaque, DestaqueNumero } from '@/components/vivo';
import { useToast } from '@/hooks/use-toast';
import { useConferir, useImportar, useListas, type Gravado } from '@/hooks/useImportar';
import { useHoje } from '@/hooks/useHoje';
import { friendlyDbError } from '@/lib/dbErrors';
import { baixarFora, lerPlanilha, paraConferir, resolver, type Achado, type Estado, type Linha, type Pronta, type Respostas } from '@/lib/importar';
import { cn } from '@/lib/utils';
import { downloadImportTemplate } from '@/utils/importTemplate';
import ImportarAntiga from './ImportarAntiga';

const VISUAL = 'siscampo:importar';
const ESTADOS: [Estado, string, string][] = [['ok', 'prontos', 'parte-1'], ['aviso', 'entram, mas falta um dado', 'bg-blue-600 dark:bg-blue-400'], ['erro', 'não entram sem corrigir', 'bg-amber-600 dark:bg-amber-500'], ['fora', 'ficam de fora', 'parte-4']];
const FILTROS = [['', 'Todas'], ['ok', 'Prontas'], ['x', 'Com dúvida']] as const;
const conta = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
interface Arquivo { nome: string; linhas: Linha[]; envio: string }

function Telas({ usarAntiga }: { usarAntiga: () => void }) {
  const nav = useNavigate(), { toast } = useToast(), hoje = useHoje(), listas = useListas(), gravar = useImportar(), mandando = useRef(false);
  const [arquivo, setArquivo] = useState<Arquivo | null>(null), [lendo, setLendo] = useState(false), [erroArquivo, setErroArquivo] = useState('');
  const [respostas, setRespostas] = useState<Respostas>({}), [feito, setFeito] = useState<(Gravado & { prontas: Pronta[] }) | null>(null), [filtro, setFiltro] = useState<'' | 'ok' | 'x'>(''), [cabem, setCabem] = useState(30), [duvidasNaTela, setDuvidasNaTela] = useState(12);

  const perguntas = useMemo(() => (arquivo && listas.data ? paraConferir(arquivo.linhas, respostas, listas.data, hoje) : null), [arquivo, respostas, listas.data, hoje]);
  const conferencia = useConferir(arquivo?.envio ?? '', feito ? null : perguntas), ultimos = useRef<{ envio: string; dados: Achado[] } | null>(null);
  // Se uma conferência falha, a tela segue com a última que deu certo; importar fica travado até conferir de novo.
  if (conferencia.data && arquivo) ultimos.current = { envio: arquivo.envio, dados: conferencia.data };
  const achados = conferencia.data ?? (ultimos.current?.envio === arquivo?.envio ? ultimos.current?.dados : undefined);
  const r = useMemo(() => (arquivo && listas.data && achados ? resolver(arquivo.linhas, respostas, listas.data, achados, hoje) : null), [arquivo, respostas, listas.data, achados, hoje]);

  const voltar = () => { setArquivo(null); setRespostas({}); setFeito(null); setFiltro(''); setCabem(30); setDuvidasNaTela(12); setErroArquivo(''); gravar.reset(); window.scrollTo(0, 0); };
  const abrir = async (f: File) => {
    setErroArquivo('');
    if (!/\.xlsx?$/i.test(f.name)) return setErroArquivo('Escolha um arquivo do Excel, com final .xlsx ou .xls.');
    if (f.size > 5 * 1024 * 1024) return setErroArquivo('Este arquivo é grande demais. O limite é 5 MB.');
    setLendo(true);
    try { const linhas = await lerPlanilha(await f.arrayBuffer()); setArquivo({ nome: f.name, linhas, envio: crypto.randomUUID() }); window.scrollTo(0, 0); }
    catch (e) { setErroArquivo(e instanceof Error ? e.message : 'Não foi possível ler este arquivo.'); }
    finally { setLendo(false); }
  };
  const responder = (chave: string, v: string | null) => setRespostas((a) => { const b = { ...a }; if (v === null) delete b[chave]; else b[chave] = v; return b; });

  const envios = r?.prontas.flatMap((p) => (p.envio ? [p.envio] : [])) ?? [], entram = envios.length, total = arquivo?.linhas.length ?? 0;
  const importar = async () => {
    if (!arquivo || !entram || mandando.current) return;
    mandando.current = true;
    try {
      const x = await gravar.mutateAsync({ envio: arquivo.envio, linhas: envios });
      if (x.repetidas.length) toast({ title: 'Nada foi gravado ainda', description: `${conta(x.repetidas.length, 'atendimento foi cadastrado', 'atendimentos foram cadastrados')} por outra pessoa agora há pouco. Confira de novo e importe.` });
      else { setFeito({ ...x, prontas: r!.prontas }); window.scrollTo(0, 0); }
    } catch (e) { toast({ title: 'Nada foi gravado', description: friendlyDbError(e), variant: 'destructive' }); }
    finally { mandando.current = false; }
  };

  const topo = (
    <header className="flex flex-wrap items-center gap-2">
      <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Importar planilha</h1>
      {arquivo && !feito && <Button variant="outline" className="vivo-tecla h-12 bg-card px-4 text-base" disabled={gravar.isPending} onClick={voltar}>Trocar arquivo</Button>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={downloadImportTemplate}>Baixar o modelo</DropdownMenuItem><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
  const falhou = (texto: string, denovo: () => void) => <div role="alert" className="rounded-2xl border-[1.5px] bg-card p-4"><p className="font-semibold">{texto}</p><Button variant="outline" className="vivo-tecla mt-3 h-12 bg-card text-base" onClick={denovo}>Tentar de novo</Button></div>;

  if (feito) {
    const fora = total - feito.total;
    return (
      <div className="space-y-4">{topo}
        <Destaque valor={feito.total} className="mx-auto max-w-[620px] items-center !px-5 !pb-6 !pt-6 text-center">
          <DestaqueNumero texto={feito.total.toLocaleString('pt-BR')} className="text-[64px] sm:text-[72px]" />
          <h2 className="mt-2 text-[22px] font-bold leading-tight">{feito.total === 1 ? 'atendimento entrou' : 'atendimentos entraram'} no Siscampo</h2>
          <p role="status" className="mt-1.5 text-[15px] text-foreground/75">{[feito.ja_enviado ? 'Esta planilha já tinha sido gravada; nada foi repetido' : feito.novos ? conta(feito.novos, 'produtor novo criado', 'produtores novos criados') : '', fora ? conta(fora, 'linha ficou de fora', 'linhas ficaram de fora') : 'Nenhuma linha ficou de fora'].filter(Boolean).join(' · ')}</p>
          <div className="mt-5 flex w-full flex-wrap justify-center gap-2.5">
            <Button className="vivo-tecla h-[54px] flex-[1_1_210px] text-[17px] sm:max-w-[260px]" onClick={() => nav('/services')}>Ver em Atendimentos</Button>
            {fora > 0 && <Button variant="outline" className="vivo-tecla h-[54px] flex-[1_1_210px] bg-card text-base sm:max-w-[260px]" onClick={() => void baixarFora(feito.prontas)}><Download className="gesto-desce vivo-gesto mr-2 h-5 w-5" />Baixar as de fora</Button>}
          </div>
        </Destaque>
        <p className="text-center"><Button variant="outline" className="vivo-tecla h-12 bg-card px-5 text-base" onClick={voltar}>Importar outra planilha</Button></p>
      </div>
    );
  }

  if (!arquivo) return (
    <div className="space-y-4">{topo}
      {listas.isError ? falhou('Não foi possível carregar os nomes do cadastro.', () => void listas.refetch()) : <Soltar pronto={!!listas.data} lendo={lendo} enviar={(f) => void abrir(f)} />}
      {erroArquivo && <p role="alert" className="rounded-xl bg-amber-100 px-4 py-3 font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-100">{erroArquivo}</p>}
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] bg-card p-4">
        <p className="min-w-0 flex-[1_1_240px]"><strong className="block">Ainda não tem a planilha?</strong><span className="text-[15px] text-foreground/75">Baixe o modelo e preencha produtor, serviço, situação e data.</span></p>
        <Button variant="outline" className="vivo-tecla h-12 bg-card px-5 text-base" onClick={downloadImportTemplate}><Download className="gesto-desce vivo-gesto mr-2 h-5 w-5" />Baixar o modelo</Button>
      </section>
    </div>
  );

  const nome = <p className="!mt-1 text-[15px] text-foreground/75 [overflow-wrap:anywhere]">{arquivo.nome} · {conta(total, 'linha', 'linhas')}</p>;
  if (!r) return <div className="space-y-4">{topo}{nome}{conferencia.isError ? falhou(friendlyDbError(conferencia.error), () => void conferencia.refetch()) : <div role="status" className="space-y-4"><span className="sr-only">Conferindo a planilha…</span><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /></div>}</div>;

  const quantos = (e: Estado) => r.prontas.filter((p) => p.estado === e).length, abertas = r.duvidas.filter((d) => d.resposta === null).length;
  const novos = new Map(r.prontas.flatMap((p) => (p.novo ? [[p.novo, p.linha.producerName] as const] : []))), listaNovos = [...novos.values()];
  const lista = r.prontas.filter((p) => !filtro || (filtro === 'ok') === (p.estado === 'ok')), conferindo = conferencia.isFetching;
  return (
    <div className="space-y-4">{topo}{nome}
      <Destaque valor={entram} className="!pb-4">
        <div className="grid gap-x-8 gap-y-2 md:grid-cols-2 md:items-center">
          <div><DestaqueNumero texto={entram.toLocaleString('pt-BR')} legenda={entram === 1 ? 'atendimento pronto para entrar' : 'atendimentos prontos para entrar'} className="text-[54px] sm:text-[60px]" />
            <div aria-hidden className="mt-3 flex h-4 gap-0.5 overflow-hidden rounded-full">{ESTADOS.map(([e, , cor]) => (quantos(e) ? <span key={e} className={cn('min-w-[5px] rounded-[3px] transition-[flex-grow] duration-500 motion-reduce:transition-none', cor)} style={{ flex: `${quantos(e)} 1 0` }} /> : null))}</div></div>
          <dl>{ESTADOS.map(([e, t, cor]) => <div key={e} className="flex items-baseline justify-between gap-3 border-t py-2 text-base first:border-t-0"><dt><span aria-hidden className={cn('mr-2.5 inline-block h-3 w-3 rounded-[3px]', cor)} />{t}</dt><dd className="font-bold tabular-nums">{quantos(e)}</dd></div>)}</dl>
        </div>
      </Destaque>

      {r.duvidas.length > 0 && <section className="space-y-3"><h2 className="text-[19px] font-bold">{abertas ? 'O que precisa de você' : 'Tudo respondido'}</h2>
        {r.duvidas.slice(0, duvidasNaTela).map((d) => <CartaoDuvida key={d.chave} d={d} responder={(v) => responder(d.chave, v)} />)}
        {r.duvidas.length > duvidasNaTela && <Button variant="outline" className="vivo-tecla h-12 w-full bg-card text-base sm:w-auto sm:px-6" onClick={() => setDuvidasNaTela((n) => n + 20)}>Mostrar mais {Math.min(20, r.duvidas.length - duvidasNaTela)} de {r.duvidas.length - duvidasNaTela}</Button>}
      </section>}
      {listaNovos.length > 0 && <p className="rounded-xl bg-primary/10 px-4 py-3 text-[15px] [overflow-wrap:anywhere]"><strong>{conta(listaNovos.length, 'produtor novo será criado', 'produtores novos serão criados')}:</strong> {listaNovos.slice(0, 12).join(', ')}{listaNovos.length > 12 && ` e mais ${listaNovos.length - 12}`}.</p>}

      <section className="space-y-3"><h2 className="text-[19px] font-bold">Linhas da planilha</h2>
        <div role="group" aria-label="Mostrar linhas" className="flex w-fit max-w-full overflow-hidden rounded-xl border-[1.5px] bg-card">{FILTROS.map(([v, t]) => <button key={v} type="button" aria-pressed={filtro === v} onClick={() => { setFiltro(v); setCabem(30); }} className={cn('min-h-12 border-l px-4 font-semibold transition-colors first:border-l-0', filtro === v ? 'bg-primary text-primary-foreground' : 'hover:bg-primary/10')}>{t}</button>)}</div>
        {lista.length ? <ul className="overflow-hidden rounded-2xl border-[1.5px] bg-card">{lista.slice(0, cabem).map((p) => <LinhaDaPlanilha key={p.linha.n} p={p} />)}</ul> : <p className="rounded-2xl border-[1.5px] bg-card p-4">Nenhuma linha aqui.</p>}
        {lista.length > cabem && <Button variant="outline" className="vivo-tecla h-12 w-full bg-card text-base sm:w-auto sm:px-6" onClick={() => setCabem((n) => n + 100)}>Mostrar mais {Math.min(100, lista.length - cabem)} de {lista.length - cabem}</Button>}
      </section>

      {conferencia.isError && falhou('Não foi possível conferir a última resposta.', () => void conferencia.refetch())}
      <div className="sticky bottom-0 z-20 flex items-center gap-3 border-t-[1.5px] bg-background py-3">
        <p role="status" className="min-w-0 flex-1 text-[15px] leading-tight sm:text-base"><strong className="block">{conta(entram, 'atendimento entra', 'atendimentos entram')}</strong><span className="text-foreground/75">{conferindo ? 'Conferindo…' : conta(total - entram, 'fica de fora', 'ficam de fora')}</span></p>
        <Button className="vivo-tecla h-[54px] min-w-[138px] text-[17px] sm:min-w-[300px]" disabled={!entram || conferindo || conferencia.isError || gravar.isPending} onClick={() => void importar()}>{gravar.isPending ? 'Gravando…' : `Importar ${entram.toLocaleString('pt-BR')}`}</Button>
      </div>
    </div>
  );
}

export default function ImportServicesPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => { try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ } setAntiga(v); };
  return antiga ? <ImportarAntiga usarNova={() => trocar(false)} /> : <AppLayout><Telas usarAntiga={() => trocar(true)} /></AppLayout>;
}
