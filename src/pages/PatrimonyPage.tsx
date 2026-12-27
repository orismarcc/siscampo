import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { MoreHorizontal, Plus, Search, X } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import '@/components/analises/analises.css';
import '@/components/patrimonio/patrimonio.css';
import { Janela } from '@/components/analises/Janela';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Falhou, TECLA } from '@/components/entregas/Pecas';
import { PatrimonyForm, type PatrimonyFormPayload } from '@/components/forms/PatrimonyForm';
import { AppLayout } from '@/components/layout/AppLayout';
import { Abas, CartaoDoBem, ValorDosBens } from '@/components/patrimonio/Estante';
import { JanelaFicha, JanelaMudar, JanelaUnidades } from '@/components/patrimonio/Janelas';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ToastAction } from '@/components/ui/toast';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useBem, useDesfazerMudanca, useEstante, useMudarDeLugar } from '@/hooks/usePatrimonio';
import { useCreatePatrimony, useCreatePatrimonyTransfer, useDeletePatrimony, useUpdatePatrimony } from '@/hooks/useSupabaseData';
import { supabase } from '@/integrations/supabase/client';
import { diaDeHoje } from '@/lib/dams';
import { friendlyDbError } from '@/lib/dbErrors';
import { SITUACOES, bens, type Antes, type Bem, type FiltrosBens, type Mudanca } from '@/lib/patrimonio';
import { telaSobDemanda } from '@/lib/telas';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const PatrimonioAntigo = telaSobDemanda(() => import('@/pages/PatrimonioAntigo') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:patrimonio', PARTE = 24, SELETOR = 'h-12 min-w-0 flex-[1_1_150px] cursor-pointer text-ellipsis rounded-xl border-[1.5px] bg-card px-3 text-base sm:max-w-[260px]';
type Confirmar = { que: 'baixa' | 'excluir'; b: Bem };

function Patrimonio({ usarAntiga }: { usarAntiga: () => void }) {
  const [url, setUrl] = useSearchParams(), lugar = useLocation(), nav = useNavigate(), { isAssistente, canDelete } = useAuth(), { toast } = useToast(), muda = !isAssistente, p = (k: string) => url.get(k) ?? '';
  // A busca fica na memória da página, nunca no endereço: pode ser o nome de uma pessoa.
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState(''), [limite, setLimite] = useState(PARTE), [mudando, setMudando] = useState(false), [erro, setErro] = useState(''), [form, setForm] = useState<{ b: Bem | null } | null>(null), [confirmar, setConfirmar] = useState<Confirmar | null>(null), de = useRef<HTMLElement | null>(null), enviando = useRef(false);
  useEffect(() => { if (texto.trim() === busca) return; const t = setTimeout(() => { setBusca(texto.trim()); setLimite(PARTE); }, texto.trim() ? 250 : 0); return () => clearTimeout(t); }, [texto, busca]);

  const id = url.get('bem'), nome = url.get('nome'), filtros: FiltrosBens = { busca, tipo: p('tipo'), situacao: p('situacao'), ano: p('ano') }, tela = useEstante(filtros, limite), d = tela.data, um = useBem(id), b = um.data?.bem;
  const criar = useCreatePatrimony(), registrar = useCreatePatrimonyTransfer(), editar = useUpdatePatrimony(), excluir = useDeletePatrimony(), mudar = useMudarDeLugar(), desfazer = useDesfazerMudanca(), temFiltro = !!(busca || filtros.tipo || filtros.situacao || filtros.ano), situacao = SITUACOES.find(([v]) => v === filtros.situacao);

  const filtrar = (x: Record<string, string>) => { setLimite(PARTE); setUrl((u) => { const q = new URLSearchParams(u); Object.entries(x).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k))); return q; }, { replace: true }); };
  // Cada janela é um passo no histórico: o botão Voltar do celular fecha a janela, não a tela.
  const abrir = (x: Record<string, string>) => { const q = new URLSearchParams(url); Object.entries(x).forEach(([k, v]) => q.set(k, v)); setMudando(false); setErro(''); nav(`/patrimony?${q}`, { state: { daqui: true } }); };
  const fechar = () => { setMudando(false); setErro(''); if ((lugar.state as { daqui?: boolean } | null)?.daqui) { nav(-1); return; } const q = new URLSearchParams(url); if (id) q.delete('bem'); else { q.delete('nome'); q.delete('do'); } nav(`/patrimony${q.size ? `?${q}` : ''}`, { replace: true }); };

  const voltarAtras = (mudanca: string, antes: Antes) => desfazer.mutate({ mudanca, antes }, {
    onSuccess: (fez) => toast(fez ? { title: 'Desfeito. O bem voltou como estava.' } : { title: 'Não foi desfeito', description: 'O bem já mudou de novo depois disso.' }),
    onError: (e: Error) => toast({ title: 'Não foi desfeito', description: friendlyDbError(e), variant: 'destructive' }),
  });
  // O segundo toque pode chegar antes de o botão travar: quem segura é `enviando`.
  const guardar = (mudanca: string, m: Mudanca) => { if (!b || enviando.current) return; enviando.current = true; setErro(''); mudar.mutate({ mudanca, bem: b.id, m }, {
    onSuccess: (antes) => { setMudando(false); toast({ duration: 12000, className: '!pointer-events-auto', title: 'Guardado', description: `${b.name}${m.lugar.trim() ? `: ${m.lugar.trim()}` : ''}`, action: antes ? <ToastAction altText="Desfazer a mudança" className="h-11 px-4 text-base" onClick={() => voltarAtras(mudanca, antes)}>Desfazer</ToastAction> : undefined }); },
    onError: (e: Error) => setErro(`Nada foi guardado. ${friendlyDbError(e)}`),
    onSettled: () => { enviando.current = false; },
  }); };
  // A janela do cadastro só fecha depois que o banco confirma.
  const salvar = async ({ location, responsible_name, responsible_phone, condition, ...x }: PatrimonyFormPayload) => {
    if (form?.b) { await editar.mutateAsync({ id: form.b.id, ...x }); return; }
    const novo = await criar.mutateAsync({ ...x, location, responsible_name, responsible_phone, condition });
    if (location || responsible_name || condition) {
      const { data: { user } } = await supabase.auth.getUser();
      // O bem já existe: se só o histórico falhar, o aviso aparece e o cadastro não é repetido.
      await registrar.mutateAsync({ patrimonyId: novo.id, transfer: { patrimony_id: novo.id, transferred_at: x.acquisition_date ?? diaDeHoje(), location: location ?? null, responsible_name: responsible_name ?? null, responsible_phone: responsible_phone ?? null, condition, notes: 'Registro inicial do bem', created_by: user?.id ?? null } }).catch(() => undefined);
    }
    abrir({ bem: novo.id });
  };
  const confirmado = async () => { if (!confirmar) return; const { que, b: alvo } = confirmar; try { if (que === 'baixa') await editar.mutateAsync({ id: alvo.id, written_off: !alvo.written_off }); else { await excluir.mutateAsync(alvo.id); fechar(); } } catch { /* o aviso já apareceu */ } };

  const cartoes = d?.cartoes ?? [], alvo = confirmar?.b;
  return (
    <div className="pat space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Patrimônio</h1>
        {muda && <Button className="vivo-tecla h-12 px-4 text-base" onClick={() => setForm({ b: null })}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Novo bem</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      {tela.isError && <Falhou texto={d ? 'Não foi possível atualizar. Estes são os últimos dados carregados.' : 'Não foi possível carregar os bens. Nada foi apagado.'} tentar={() => void tela.refetch()} />}
      {!d ? !tela.isError && <div role="status" aria-label="Carregando os bens" className="space-y-4"><Skeleton className="h-60 rounded-2xl" /><div className="pat-est">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-72 rounded-2xl" />)}</div></div>
        : !d.resumo.n && !d.resumo.baixados ? <div className="grid justify-items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-8 text-center"><p>Nenhum bem cadastrado ainda.</p>{muda && <Button className="vivo-tecla h-12 text-base" onClick={() => setForm({ b: null })}>Cadastrar o primeiro</Button>}</div> : (
          <>
            <ValorDosBens d={d} semValor={() => filtrar({ situacao: 'sem_valor', tipo: '', ano: '' })} />
            <Abas d={d} tipo={filtros.tipo!} mudar={(tipo) => filtrar({ tipo })} />
            <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input type="search" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nome, número, lugar ou pessoa" aria-label="Buscar bem" className="h-14 rounded-xl border-[1.5px] bg-card pl-12 text-lg" /></div>
            <div className="flex flex-wrap gap-2.5">
              <select aria-label="Situação" className={SELETOR} value={filtros.situacao} onChange={(e) => filtrar({ situacao: e.target.value })}><option value="">Qualquer situação</option>{SITUACOES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
              <select aria-label="Ano da compra" className={SELETOR} value={filtros.ano} onChange={(e) => filtrar({ ano: e.target.value })}><option value="">Qualquer ano de compra</option>{d.anos.map((a) => <option key={a}>{a}</option>)}</select>
              {temFiltro && <button type="button" className={TECLA} onClick={() => { setTexto(''); setBusca(''); filtrar({ tipo: '', situacao: '', ano: '' }); }}><X aria-hidden className="h-5 w-5" />Limpar</button>}
            </div>
            <section aria-busy={tela.isPlaceholderData} className={`transition-opacity duration-200 ${tela.isPlaceholderData ? 'opacity-60' : ''}`}>
              <h2 className="mb-2.5 text-[19px] font-bold tracking-tight" aria-live="polite">{bens(d.bens)}{situacao && ` ${situacao[2]}`}</h2>
              {cartoes.length ? <ul className="pat-est">{cartoes.map((c, i) => <CartaoDoBem key={`${c.tipo}/${c.id}`} c={c} i={i % PARTE} abrir={(el) => { de.current = el; abrir(c.n > 1 ? { nome: c.nome, do: c.tipo } : { bem: c.id }); }} />)}</ul>
                : <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Nenhum bem encontrado{busca && ` com "${busca}"`}.</p>}
              {cartoes.length < d.total && <button type="button" className={`${TECLA} mt-4 w-full sm:w-auto`} disabled={tela.isPlaceholderData} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {d.total - cartoes.length})</button>}
            </section>
          </>)}

      {nome && !id && <JanelaUnidades key={nome} nome={nome} filtros={{ ...filtros, nome, tipo: p('do') }} de={de.current} fechar={fechar} abrir={(x) => abrir({ bem: x })} />}
      {id && !b && <Janela aberta fechar={fechar} de={de.current} titulo="Bem"><div className="pat-j">{um.isError ? <Falhou texto="Não foi possível carregar este bem." tentar={() => void um.refetch()} /> : um.isLoading ? <Skeleton className="h-64 rounded-xl" /> : <p className="py-6 text-center">Este bem não existe mais.</p>}</div></Janela>}
      {id && b && !mudando && <JanelaFicha key={b.id} b={b} maquina={um.data!.maquina} de={de.current} muda={muda} exclui={canDelete} gravando={editar.isPending || excluir.isPending} fechar={fechar} mudar={() => { setErro(''); setMudando(true); }} editar={() => setForm({ b })} baixa={() => setConfirmar({ que: 'baixa', b })} excluir={() => setConfirmar({ que: 'excluir', b })} />}
      {id && b && mudando && <JanelaMudar b={b} de={de.current} gravando={mudar.isPending} erro={erro} fechar={() => setMudando(false)} guardar={guardar} />}
      <PatrimonyForm open={!!form} onOpenChange={(o) => { if (!o) setForm(null); }} item={form?.b ?? null} onSubmit={salvar} />
      <ConfirmDialog open={!!confirmar} onOpenChange={(o) => { if (!o) setConfirmar(null); }} onConfirm={() => void confirmado()} variant={confirmar?.que === 'excluir' ? 'destructive' : undefined}
        title={confirmar?.que === 'excluir' ? `Excluir ${alvo?.name}?` : alvo?.written_off ? 'Desfazer a baixa?' : `Dar baixa em ${alvo?.name}?`} confirmLabel={confirmar?.que === 'excluir' ? 'Excluir' : alvo?.written_off ? 'Desfazer a baixa' : 'Dar baixa'}
        description={confirmar?.que === 'excluir' ? 'As fotos e o histórico dele também são apagados. Não dá para desfazer. Se o bem só saiu de uso, prefira dar baixa.' : alvo?.written_off ? 'Ele volta para a estante e para a soma do valor.' : 'Ele sai da estante e da soma do valor, mas continua guardado. Para achar depois, escolha "Com baixa" em Situação.'} />
    </div>
  );
}

export default function PatrimonyPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><PatrimonioAntigo usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Patrimonio usarAntiga={() => trocar(true)} /></AppLayout>;
}
