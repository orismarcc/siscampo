// Caderno da associação: a única tela do presidente e do colaborador.
import { useRef, useState, type ReactNode } from 'react';
import { ChevronRight, Loader2, LogOut, MapPin, Plus } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/entregas/entregas.css';
import '@/components/sefaz/sefaz.css';
import '@/components/associacoes/associacoes.css';
import { FichaDados, Marca } from '@/components/caderno/FichaDados';
import { BotaoAjuda } from '@/components/Ajuda';
import { Janela } from '@/components/analises/Janela';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Dados, Falhou, TECLA } from '@/components/entregas/Pecas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useApagarAtendimento, useAssociados, useGravar, useMeusAtendimentos, useOpcoes } from '@/hooks/useCaderno';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useHoje } from '@/hooks/useHoje';
import { useToast } from '@/hooks/use-toast';
import type { AtendimentoAssociacao } from '@/lib/associacoes';
import { SITUACOES, acharAssociados, digitos, formatarCpf, situacaoDe, type Associado, type Opcoes, type Situacao } from '@/lib/caderno';

const PARTE = 30;
const CAMPO = 'mt-1.5 h-12 text-base';
const Vazio = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border-[1.5px] border-dashed p-6 text-center">{children}</p>;
const Selo = ({ a }: { a: AtendimentoAssociacao }) => <span className={`inline-block rounded-full px-2 py-0.5 text-[13px] font-semibold ${situacaoDe(a).cor}`}>{situacaoDe(a).rotulo}</span>;
const Abrir = ({ children }: { children: ReactNode }) => <span className="inline-flex shrink-0 items-center text-[15px] font-semibold text-primary">{children}<ChevronRight aria-hidden className="h-5 w-5" /></span>;
const dataBR = (d: string) => d.split('-').reverse().join('/');
const numero = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);
const texto = (v: number | string | null) => (v == null ? '' : String(v).replace('.', ','));
function Escolha<T extends string | boolean>({ nome, opcoes, valor, mudar }: { nome: string; opcoes: [T, string][]; valor: T | null; mudar: (v: T) => void }) {
  return <fieldset><legend className="text-base font-semibold">{nome}</legend><div className="mt-1.5 flex flex-wrap gap-2">{opcoes.map(([v, r]) => <button key={String(v)} type="button" aria-pressed={valor === v} onClick={() => mudar(v)} className={`${TECLA} flex-1 aria-pressed:!bg-primary aria-pressed:text-primary-foreground`}>{r}</button>)}</div></fieldset>;
}
const Lista = ({ id, nome, valor, mudar, itens, vazio }: { id: string; nome: string; valor: string; mudar: (v: string) => void; itens: { id: string; nome: string }[]; vazio: string }) => (
  <div><Label htmlFor={id} className="text-base font-semibold">{nome}</Label><select id={id} value={valor} onChange={(e) => mudar(e.target.value)} className="mt-1.5 h-12 w-full rounded-md border border-input bg-background px-3 text-base"><option value="">{vazio}</option>{itens.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</select></div>
);
const Salvar = ({ espera, falta, onClick }: { espera: boolean; falta: string; onClick: () => void }) => (
  <div className="w-full">{falta && <p className="mb-2 text-[15px] text-foreground/75">{falta}</p>}<Button className="vivo-tecla h-12 w-full text-base" disabled={espera || !!falta} onClick={onClick}>{espera && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}Salvar</Button></div>
);

function FichaProdutor({ p, fechar, salvo }: { p: Associado | null; fechar: () => void; salvo: (id: string) => void }) {
  const gravar = useGravar('associacao_produtores', p ? 'Cadastro atualizado' : 'Produtor cadastrado'), gps = useGeolocation(), { toast } = useToast(), ocupado = useRef(false);
  const [id] = useState(() => p?.id ?? crypto.randomUUID());
  const [nome, setNome] = useState(p?.nome ?? ''), [cpf, setCpf] = useState(p?.cpf ?? ''), [fone, setFone] = useState(p?.telefone ?? ''), [lugar, setLugar] = useState(p?.comunidade ?? ''), [ref, setRef] = useState(p?.referencia ?? ''), [associado, setAssociado] = useState<boolean | null>(p?.associado ?? null);
  const [ponto, setPonto] = useState(p?.latitude != null && p.longitude != null ? { latitude: Number(p.latitude), longitude: Number(p.longitude) } : null);
  const falta = nome.trim().length < 3 ? 'Escreva o nome completo.' : digitos(cpf).length !== 11 ? 'O CPF tem 11 números.' : lugar.trim().length < 2 ? 'Escreva o assentamento ou a comunidade.' : associado === null ? 'Marque se é associado.' : '';
  const marcar = async () => { try { setPonto(await gps.getCurrentPosition()); } catch (e) { toast({ title: 'Não foi possível marcar o local', description: (e as Error).message, variant: 'destructive' }); } };
  const salvar = async () => {
    if (ocupado.current) return; ocupado.current = true;
    try {
      await gravar.mutateAsync({ id, antes: p?.updated_at, dados: { nome: nome.trim(), cpf: digitos(cpf), telefone: fone.trim() || null, comunidade: lugar.trim(), referencia: ref.trim() || null, associado, latitude: ponto ? Number(ponto.latitude.toFixed(6)) : null, longitude: ponto ? Number(ponto.longitude.toFixed(6)) : null } });
      salvo(id);
    } catch { /* aviso já exibido; o que foi digitado continua */ } finally { ocupado.current = false; }
  };
  return <Janela aberta fechar={() => { if (!gravar.isPending) fechar(); }} titulo={p ? 'Editar produtor' : 'Cadastrar produtor'} pe={<Salvar espera={gravar.isPending} falta={falta} onClick={() => void salvar()} />}>
    <div className="space-y-3.5">
      <div><Label htmlFor="cad-nome" className="text-base font-semibold">Nome completo</Label><Input id="cad-nome" className={CAMPO} maxLength={120} autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
      <div><Label htmlFor="cad-cpf" className="text-base font-semibold">CPF</Label><Input id="cad-cpf" className={CAMPO} inputMode="numeric" autoComplete="off" value={formatarCpf(cpf)} onChange={(e) => setCpf(digitos(e.target.value).slice(0, 11))} /></div>
      <div><Label htmlFor="cad-fone" className="text-base font-semibold">Telefone (se tiver)</Label><Input id="cad-fone" className={CAMPO} inputMode="tel" maxLength={20} autoComplete="off" value={fone} onChange={(e) => setFone(e.target.value)} /></div>
      <div><Label htmlFor="cad-lugar" className="text-base font-semibold">Assentamento ou comunidade</Label><Input id="cad-lugar" className={CAMPO} maxLength={120} value={lugar} onChange={(e) => setLugar(e.target.value)} /></div>
      <div><p className="text-base font-semibold">Localização</p>
        <div className="mt-1.5 flex flex-wrap gap-2"><button type="button" className={`${TECLA} flex-1`} disabled={gps.isLoading} onClick={() => void marcar()}>{gps.isLoading ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <MapPin aria-hidden className="h-5 w-5" />}{ponto ? 'Marcar de novo' : 'Estou na propriedade: marcar'}</button>{ponto && <button type="button" className={TECLA} onClick={() => setPonto(null)}>Tirar</button>}</div>
        {ponto && <p role="status" className="mt-1 text-[15px]">Local marcado: {ponto.latitude.toFixed(5)}, {ponto.longitude.toFixed(5)}</p>}
      </div>
      <div><Label htmlFor="cad-ref" className="text-base font-semibold">Como chegar</Label><Textarea id="cad-ref" className="mt-1.5 text-base" maxLength={300} value={ref} onChange={(e) => setRef(e.target.value)} /></div>
      <Escolha<boolean> nome="É associado?" opcoes={[[true, 'Sim'], [false, 'Não']] as [boolean, string][]} valor={associado} mudar={setAssociado} />
      <p className="ass-como">Avise o produtor: estes dados ficam no cadastro da associação e a Secretaria de Agricultura pode ver.</p>
    </div>
  </Janela>;
}

function FichaAtendimento({ a, op, produtores, hoje, fechar }: { a: AtendimentoAssociacao | null; op: Opcoes; produtores: Associado[]; hoje: string; fechar: () => void }) {
  const gravar = useGravar('associacao_atendimentos', a ? 'Atendimento atualizado' : 'Atendimento cadastrado'), ocupado = useRef(false);
  const [id] = useState(() => a?.id ?? crypto.randomUUID());
  const cedidas = op.maquinas.filter((m) => m.cedida || m.id === a?.machinery_id);
  const [quem, setQuem] = useState(a?.associado_id ?? ''), [busca, setBusca] = useState(''), [novo, setNovo] = useState(false);
  const [servico, setServico] = useState(a?.demand_type_id ?? ''), [maquina, setMaquina] = useState(a ? a.machinery_id ?? '' : cedidas.length === 1 ? cedidas[0].id : '');
  const [sit, setSit] = useState<Situacao>(a?.situacao ?? 'fila'), [data, setData] = useState(a?.data_atendimento ?? hoje);
  const [horas, setHoras] = useState(texto(a?.horas ?? null)), [area, setArea] = useState(texto(a?.area_ha ?? null)), [litros, setLitros] = useState(texto(a?.combustivel_litros ?? null)), [obs, setObs] = useState(a?.observacao ?? '');
  const escolhido = produtores.find((p) => p.id === quem), achados = acharAssociados(produtores, busca);
  const ruim = sit === 'feito' && [horas, area, litros].some((v) => { const n = numero(v); return n !== null && !(n >= 0 && n < 100000); });
  const falta = !quem ? 'Escolha o produtor.' : !servico ? 'Escolha o serviço.' : !data ? 'Informe a data.' : ruim ? 'Confira os números.' : '';
  const salvar = async () => {
    if (ocupado.current) return; ocupado.current = true;
    const feito = sit === 'feito';
    try {
      await gravar.mutateAsync({ id, antes: a?.updated_at, dados: { associacao_id: a?.associacao_id ?? produtores.find((p) => p.id === quem)!.associacao_id, associado_id: quem, demand_type_id: servico, machinery_id: maquina || null, situacao: sit, data_atendimento: data, horas: feito ? numero(horas) : null, area_ha: feito ? numero(area) : null, combustivel_litros: feito ? numero(litros) : null, observacao: obs.trim() || null } });
      fechar();
    } catch { /* aviso já exibido */ } finally { ocupado.current = false; }
  };
  return <>
    <Janela aberta={!novo} fechar={() => { if (!gravar.isPending && !novo) fechar(); }} titulo={a ? 'Editar atendimento' : 'Cadastrar atendimento'} pe={<Salvar espera={gravar.isPending} falta={falta} onClick={() => void salvar()} />}>
      <div className="space-y-3.5">
        {escolhido ? <div><p className="text-base font-semibold">Produtor</p><p className="break-words text-[17px]"><strong>{escolhido.nome}</strong> <Marca sim={escolhido.associado} /></p><button type="button" className={`${TECLA} mt-1.5`} onClick={() => setQuem('')}>Trocar produtor</button></div> : <div>
          <Label htmlFor="cad-busca" className="text-base font-semibold">Produtor: nome ou CPF</Label><Input id="cad-busca" className={CAMPO} autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {achados.length > 0 && <ul className="ass-lst mt-2">{achados.slice(0, 6).map((p) => <li key={p.id}><button type="button" className="ass-ln" onClick={() => setQuem(p.id)}><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{p.nome}</strong><span className="text-[15px] text-foreground/75">{p.comunidade}</span></span><Abrir>Escolher</Abrir></button></li>)}</ul>}
          {achados.length > 6 && <p className="mt-1 text-[15px]">Há mais {achados.length - 6}. Escreva mais para achar.</p>}
          <button type="button" className={`${TECLA} mt-2 w-full`} onClick={() => setNovo(true)}><Plus aria-hidden className="h-5 w-5" />Cadastrar produtor novo</button>
        </div>}
        <Lista id="cad-serv" nome="Serviço" valor={servico} mudar={setServico} vazio="Escolha" itens={op.servicos.filter((s) => s.ativo || s.id === servico)} />
        <Lista id="cad-maq" nome="Máquina usada" valor={maquina} mudar={setMaquina} vazio="Sem máquina ou não informar" itens={cedidas} />
        <Escolha<Situacao> nome="Situação" opcoes={SITUACOES.map((s) => [s.id, s.rotulo] as [Situacao, string])} valor={sit} mudar={setSit} />
        {sit === 'feito' && <><div><Label htmlFor="cad-data" className="text-base font-semibold">Data do serviço</Label><Input id="cad-data" type="date" className={CAMPO} max={hoje} value={data} onChange={(e) => setData(e.target.value)} /></div>
          <div className="grid grid-cols-3 gap-2">{([['cad-h', 'Horas', horas, setHoras], ['cad-a', 'Área (ha)', area, setArea], ['cad-l', 'Litros', litros, setLitros]] as const).map(([i, n, v, m]) => <div key={i}><Label htmlFor={i} className="text-base font-semibold">{n}</Label><Input id={i} className={CAMPO} inputMode="decimal" value={v} onChange={(e) => m(e.target.value)} /></div>)}</div></>}
        <div><Label htmlFor="cad-obs" className="text-base font-semibold">Observação</Label><Textarea id="cad-obs" className="mt-1.5 text-base" maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} /></div>
      </div>
    </Janela>
    {novo && <FichaProdutor p={null} fechar={() => setNovo(false)} salvo={(n) => { setQuem(n); setNovo(false); }} />}
  </>;
}

export default function CadernoPage() {
  const { profile, logout } = useAuth(), hoje = useHoje(), apagar = useApagarAtendimento();
  const opcoes = useOpcoes(), prods = useAssociados(), ats = useMeusAtendimentos();
  const [aba, setAba] = useState<'at' | 'pr'>('at'), [filtro, setFiltro] = useState<Situacao | null>(null), [limite, setLimite] = useState(PARTE), [busca, setBusca] = useState('');
  const [ver, setVer] = useState<AtendimentoAssociacao | null>(null), [ficha, setFicha] = useState<Associado | null>(null);
  const [atendimento, setAtendimento] = useState<AtendimentoAssociacao | null | undefined>(undefined), [produtor, setProdutor] = useState<Associado | null | undefined>(undefined), [tirar, setTirar] = useState<AtendimentoAssociacao | null>(null);
  const op = opcoes.data, produtores = prods.data ?? [], todos = ats.data ?? [];
  const nomeDe = (x: AtendimentoAssociacao) => produtores.find((p) => p.id === x.associado_id)?.nome ?? x.produtor_nome ?? 'Produtor';
  const servico = (i: string) => op?.servicos.find((s) => s.id === i)?.nome ?? 'Serviço';
  const lista = todos.filter((x) => !filtro || situacaoDe(x).id === filtro), achados = acharAssociados(produtores, busca);
  const carregando = opcoes.isPending || prods.isPending || ats.isPending, falhou = opcoes.isError || prods.isError || ats.isError;
  const tentar = () => { void opcoes.refetch(); void prods.refetch(); void ats.refetch(); };
  const mais = (n: number) => n > limite && <button type="button" className={`${TECLA} mt-3 w-full`} onClick={() => setLimite((x) => x + PARTE)}>Mostrar mais (faltam {n - limite})</button>;

  return (
    <div className="ass min-h-dvh bg-background">
      <main className="mx-auto max-w-2xl space-y-4 p-3 pb-10 sm:p-5">
        <header className="rounded-2xl border-[1.5px] bg-card p-4">
          <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="text-[15px] text-foreground/75">Caderno da associação</p><h1 className="break-words text-[22px] font-bold leading-tight">{op?.associacao ?? 'Associação'}</h1></div><BotaoAjuda /></div>
          <div className="mt-2 flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 break-words text-[15px]">{profile?.name}{op && `, ${op.funcao}`}</p><button type="button" className={TECLA} onClick={() => void logout()}><LogOut aria-hidden className="h-5 w-5" />Sair</button></div>
        </header>

        {falhou && <Falhou texto={todos.length || produtores.length ? 'Não foi possível atualizar. Estes são os últimos dados.' : 'Não foi possível carregar. Precisa de internet.'} tentar={tentar} />}
        {carregando ? <div role="status" aria-label="Carregando o caderno" className="space-y-3"><Skeleton className="h-14 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>
          : !op ? (!falhou && <Vazio>Este acesso não está ligado a uma associação. Peça para a Secretaria conferir.</Vazio>) : <>
          <div role="group" aria-label="Parte" className="grid grid-cols-2 gap-2">{([['at', 'Atendimentos'], ['pr', `Produtores (${produtores.length})`]] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={aba === k} className={`${TECLA} aria-pressed:!bg-primary aria-pressed:text-primary-foreground`} onClick={() => { setAba(k); setLimite(PARTE); }}>{n}</button>)}</div>
          {aba === 'at' ? <>
            <Button className="vivo-tecla h-14 w-full text-lg" onClick={() => setAtendimento(null)}><Plus aria-hidden className="mr-2 h-6 w-6" />Cadastrar atendimento</Button>
            <div role="group" aria-label="Situação" className="ass-casas !grid-cols-3">{SITUACOES.map((s) => <button key={s.id} type="button" aria-pressed={filtro === s.id} onClick={() => { setFiltro(filtro === s.id ? null : s.id); setLimite(PARTE); }}><b>{todos.filter((x) => situacaoDe(x).id === s.id).length}</b><span className="text-[15px] leading-tight">{s.contador}</span></button>)}</div>
            {!lista.length ? <Vazio>{todos.length ? 'Nenhum atendimento nesta situação.' : 'Nenhum atendimento ainda. Toque em "Cadastrar atendimento".'}</Vazio> : <><ul className="ass-lst">{lista.slice(0, limite).map((x) => <li key={x.id}><button type="button" className="ass-ln" onClick={() => setVer(x)}><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{nomeDe(x)}</strong><Selo a={x} /><span className="block text-[15px] text-foreground/75">{servico(x.demand_type_id)} · {dataBR(x.data_atendimento)}</span></span><Abrir>Ver detalhes</Abrir></button></li>)}</ul>{mais(lista.length)}</>}
          </> : <>
            <Button className="vivo-tecla h-14 w-full text-lg" onClick={() => setProdutor(null)}><Plus aria-hidden className="mr-2 h-6 w-6" />Cadastrar produtor</Button>
            {!produtores.length ? <Vazio>Nenhum produtor cadastrado ainda.</Vazio> : <><div><Label htmlFor="cad-q" className="text-base font-semibold">Procurar por nome ou CPF</Label><Input id="cad-q" className={CAMPO} autoComplete="off" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(PARTE); }} /></div>
              {!achados.length ? <Vazio>Ninguém encontrado.</Vazio> : <><ul className="ass-lst">{achados.slice(0, limite).map((p) => <li key={p.id}><button type="button" className="ass-ln" onClick={() => setFicha(p)}><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{p.nome}</strong><Marca sim={p.associado} /><span className="block text-[15px] text-foreground/75">{p.comunidade}</span></span><Abrir>Ver ficha</Abrir></button></li>)}</ul>{mais(achados.length)}</>}</>}
          </>}
        </>}
      </main>

      {ver && <Janela aberta fechar={() => setVer(null)} titulo={nomeDe(ver)} pe={<div className="flex w-full gap-2"><Button className="vivo-tecla h-12 flex-1 text-base" onClick={() => { setAtendimento(ver); setVer(null); }}>Editar</Button><button type="button" className={`${TECLA} !text-destructive`} onClick={() => { setTirar(ver); setVer(null); }}>Apagar</button></div>}>
        <p className="mb-2"><Selo a={ver} /></p>
        <Dados l={[['Serviço', servico(ver.demand_type_id)], ['Data', dataBR(ver.data_atendimento)], ['Máquina', op?.maquinas.find((m) => m.id === ver.machinery_id)?.nome], ['Horas', ver.horas != null ? `${texto(ver.horas)} h` : null], ['Área', ver.area_ha != null ? `${texto(ver.area_ha)} ha` : null], ['Combustível', ver.combustivel_litros != null ? `${texto(ver.combustivel_litros)} L` : null], ['Observação', ver.observacao]]} />
      </Janela>}
      {ficha && <Janela aberta fechar={() => setFicha(null)} titulo={ficha.nome} pe={<Button className="vivo-tecla h-12 w-full text-base" onClick={() => { setProdutor(ficha); setFicha(null); }}>Editar cadastro</Button>}>
        <FichaDados p={ficha} />
        <h3 className="mb-2 mt-4 text-base font-bold">Atendimentos</h3>
        {todos.some((x) => x.associado_id === ficha.id) ? <ul className="ass-lst">{todos.filter((x) => x.associado_id === ficha.id).map((x) => <li key={x.id} className="p-3"><strong>{servico(x.demand_type_id)}</strong> <Selo a={x} /><span className="block text-[15px] text-foreground/75">{dataBR(x.data_atendimento)}</span></li>)}</ul> : <p>Nenhum ainda.</p>}
      </Janela>}
      {atendimento !== undefined && op && <FichaAtendimento a={atendimento} op={op} produtores={produtores} hoje={hoje} fechar={() => setAtendimento(undefined)} />}
      {produtor !== undefined && <FichaProdutor p={produtor} fechar={() => setProdutor(undefined)} salvo={() => setProdutor(undefined)} />}
      <ConfirmDialog open={!!tirar} onOpenChange={(o) => { if (!o) setTirar(null); }} title="Apagar este atendimento?" description="Não dá para desfazer." confirmLabel="Apagar" variant="destructive" onConfirm={() => { if (tirar) apagar.mutate(tirar.id); setTirar(null); }} />
    </div>
  );
}

