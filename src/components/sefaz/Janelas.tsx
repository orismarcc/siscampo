import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2, MessageCircle, Minus, Pencil, Plus, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Janela } from '@/components/analises/Janela';
import { Falhou, TECLA } from '@/components/entregas/Pecas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { acharAgora, useAchar, useFicha, usePessoaParaEditar } from '@/hooks/useSefaz';
import { useSettlements } from '@/hooks/useSupabaseData';
import { dataCurta, diaDeHoje } from '@/lib/dams';
import { friendlyDbError } from '@/lib/dbErrors';
import { detectDocType, documentPlaceholder, formatDocument, type DocType } from '@/lib/documents';
import { openWhatsApp } from '@/lib/phone';
import { TIPOS, diaValido, erroNaPessoa, escolhidoNoEnter, fimDoMes, horaDo, nomeDoMes, partesDosTipos, quantos, somaDias, type Achado, type Atendimento, type DadosDaPessoa, type Registro, type Resposta } from '@/lib/sefaz';
import { Etiqueta, Ver } from './Pecas';

const PARTE = 20, TITULO = 'mb-2 mt-5 text-base font-bold';
const Erro = ({ children }: { children: ReactNode }) => <p role="alert" className="mb-1 rounded-xl border-[1.5px] border-destructive p-3 font-semibold">{children}</p>;
const Escolha = ({ id, titulo, l, valor, mudar }: { id: string; titulo: string; l: readonly (readonly [string, string])[]; valor: string; mudar: (v: string) => void }) => <><p id={id} className={TITULO}>{titulo}</p><div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">{l.map(([v, t]) => <button key={v} type="button" className="sef-op" aria-pressed={valor === v} onClick={() => mudar(v)}>{t}</button>)}</div></>;
const SERVICOS = TIPOS.map((t) => [t, t] as const);

/** Registrar para uma pessoa ou, com `a`, mudar um atendimento que já existe. */
export function JanelaAtendimento({ nome, lugar, dia, ja: jaTem = 0, a, de, gravando, erro, fechar, registrar, mudar, tirar, ficha }: {
  nome: string; lugar: string | null; dia: string; ja?: number; a?: Atendimento; de: HTMLElement | null; gravando: boolean; erro: string; fechar: () => void;
  registrar: (r: Registro, mesmoAssim: boolean) => Promise<Resposta | null>; mudar: (r: Registro) => void; tirar: () => void; ficha?: () => void;
}) {
  const hoje = diaDeHoje(), antes: Registro = { tipo: a?.tipo ?? TIPOS[0], dia: a?.dia ?? dia, quantas: 1, nota: a?.nota ?? '' }, [r, setR] = useState(antes), [ja, setJa] = useState(jaTem);
  const por = (x: Partial<Registro>) => { setR((v) => ({ ...v, ...x })); if (x.tipo || x.dia !== undefined) setJa(0); };
  const igual = !!a && r.tipo === antes.tipo && r.dia === antes.dia && r.nota.trim() === antes.nota, certo = diaValido(r.dia, hoje) || (!!a && r.dia === antes.dia);
  const guardar = async () => { if (a) { mudar(r); return; } const x = await registrar(r, ja > 0); if (x && !x.ids.length) setJa(x.ja); };
  return (
    <Janela aberta fechar={() => { if (!gravando) fechar(); }} de={de} titulo={a ? 'Mudar atendimento' : 'Registrar atendimento'} pe={<>
      <Button className="vivo-tecla text-base" disabled={gravando || igual || !certo} onClick={() => void guardar()}>{gravando && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}{ja ? 'Guardar mais uma vez' : 'Guardar'}</Button>
      <Button variant="outline" className="vivo-tecla text-base" disabled={gravando} onClick={fechar}>Voltar</Button>
    </>}><div className="sef-j">
      <p className="text-[17px]"><strong>{nome}</strong>{lugar && <span className="block text-base text-foreground/75">{lugar}</span>}</p>
      {ficha && <button type="button" className="sef-ver" onClick={ficha}>Ver a ficha<ChevronRight aria-hidden className="h-5 w-5" /></button>}
      {erro && <Erro>{erro}</Erro>}
      {ja > 0 && <p role="status" className="sef-aviso mt-3">Já tem {quantos(ja, 'registro', 'registros')} de {r.tipo} {r.dia === hoje ? 'hoje' : `em ${dataCurta(r.dia)}`}. Se este é outro, é só guardar.</p>}
      <Escolha id="sef-tipo" titulo="Qual serviço?" l={SERVICOS} valor={r.tipo} mudar={(tipo) => por({ tipo })} />
      <Escolha id="sef-quando" titulo="Que dia?" l={[[hoje, 'Hoje'], [somaDias(hoje, -1), 'Ontem']]} valor={r.dia} mudar={(d) => por({ dia: d })} />
      <Input type="date" aria-label="Outro dia" max={hoje} value={r.dia} onChange={(e) => por({ dia: e.target.value })} className="mt-2 h-12 max-w-[200px] text-base" />
      {!certo && <p className="mt-1 font-semibold text-destructive">Escolha um dia até hoje.</p>}
      {!a && <><p id="sef-qtd" className={TITULO}>Quantas?</p><div role="group" aria-labelledby="sef-qtd" className="flex items-center gap-4"><button type="button" className={`${TECLA} w-14 !px-0`} aria-label="Menos uma" disabled={r.quantas <= 1} onClick={() => por({ quantas: r.quantas - 1 })}><Minus aria-hidden className="h-5 w-5" /></button><output aria-live="polite" className="min-w-8 text-center text-[26px] font-bold tabular-nums">{r.quantas}</output><button type="button" className={`${TECLA} w-14 !px-0`} aria-label="Mais uma" disabled={r.quantas >= 20} onClick={() => por({ quantas: r.quantas + 1 })}><Plus aria-hidden className="h-5 w-5" /></button></div></>}
      <Label htmlFor="sef-nota" className={`${TITULO} block`}>Observação</Label><Input id="sef-nota" autoComplete="off" className="h-12 text-base" placeholder="Se precisar" value={r.nota} onChange={(e) => por({ nota: e.target.value })} />
      {a && <div className="mt-6 border-t pt-4"><button type="button" className={`${TECLA} text-destructive`} disabled={gravando} onClick={tirar}>Tirar este atendimento</button></div>}
    </div></Janela>
  );
}

export function JanelaFicha({ id, de, gravando, fechar, registrar, editar, abrir, excluir }: { id: string; de: HTMLElement | null; gravando: boolean; fechar: () => void; registrar: (p: { id: string; nome: string; lugar: string | null }) => void; editar: () => void; abrir: (a: Atendimento) => void; excluir: (nome: string) => void }) {
  const [limite, setLimite] = useState(PARTE), { data: f, isError, isLoading, isPlaceholderData, refetch } = useFicha(id, limite), nav = useNavigate(), falta = <span className="font-normal text-foreground/75">Não informado</span>;
  if (!f) return <Janela aberta fechar={fechar} de={de} titulo="Pessoa"><div className="sef-j">{isError ? <Falhou texto="Não foi possível carregar esta ficha." tentar={() => void refetch()} /> : isLoading ? <Skeleton className="h-64 rounded-xl" /> : <p className="py-6 text-center">Esta pessoa não existe mais.</p>}</div></Janela>;
  const lugar = f.assentamento ?? f.localidade, dados: [string, ReactNode][] = [
    ['Assentamento', f.assentamento ?? falta], ['Localidade', f.localidade],
    ['Telefone', f.telefone ? <>{f.telefone}<button type="button" className="ml-2 inline-flex min-h-11 items-center gap-1 text-primary" aria-label={`Chamar ${f.nome} no WhatsApp`} onClick={() => openWhatsApp(f.telefone!)}><MessageCircle aria-hidden className="h-4 w-4" />WhatsApp</button></> : falta],
    [f.documento?.tipo ?? 'Documento', f.documento ? `final ${f.documento.final}` : falta],
    ['Em Produtores', f.produtor && <button type="button" className="sef-ver" onClick={() => nav(`/producers?produtor=${f.produtor}`)}>Abrir o cadastro<ChevronRight aria-hidden className="h-5 w-5" /></button>],
  ];
  return (
    <Janela aberta fechar={fechar} de={de} titulo={f.nome} pe={<>
      <Button className="vivo-tecla text-base" onClick={() => registrar({ id: f.id, nome: f.nome, lugar })}><Plus aria-hidden className="mr-2 h-5 w-5" />Registrar atendimento</Button>
      <Button variant="outline" className="vivo-tecla text-base" onClick={editar}><Pencil aria-hidden className="mr-2 h-5 w-5" />Editar dados</Button>
    </>}><div className="sef-j">
      <dl className="sef-dados">{dados.filter(([, v]) => v).map(([t, v]) => <div key={t}><dt className="shrink-0">{t}</dt><dd>{v}</dd></div>)}</dl>
      <h3 className="mb-1 mt-5 text-[17px] font-bold">{f.total ? quantos(f.total, 'atendimento', 'atendimentos') : 'Ainda não foi atendida'}</h3>
      {f.total > 0 && <>
        <dl className="sef-dados mb-3">{partesDosTipos(f.tipos).map((p) => <div key={p.nome}><dt>{p.nome}</dt><dd>{p.valor}</dd></div>)}</dl>
        <ul className="sef-lst">{f.itens.map((a) => <li key={a.id}><button type="button" onClick={() => abrir({ ...a, pessoa: f.id, nome: f.nome, lugar })}><span className="min-w-0 flex-1"><strong className="block">{dataCurta(a.dia)}{horaDo(a) && `, ${horaDo(a)}`}</strong><span className="mt-1 flex flex-wrap items-center gap-2"><Etiqueta tipo={a.tipo} />{a.nota && <span className="min-w-0 break-words text-[15px] text-foreground/75">{a.nota}</span>}</span></span><Ver>Abrir</Ver></button></li>)}</ul>
        {f.itens.length < f.total && <button type="button" className={`${TECLA} mt-3 w-full`} disabled={isPlaceholderData} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {f.total - f.itens.length})</button>}
      </>}
      {!f.total && <div className="mt-4 border-t pt-4"><button type="button" className={`${TECLA} text-destructive`} disabled={gravando} onClick={() => excluir(f.nome)}>Excluir este cadastro</button></div>}
    </div></Janela>
  );
}

/** Cadastro novo ou edição. Só fecha depois que o banco confirma. */
export function JanelaPessoa({ id, nome = '', de, gravando, erro, fechar, guardar }: { id: string | null; nome?: string; de: HTMLElement | null; gravando: boolean; erro: string; fechar: () => void; guardar: (d: Partial<DadosDaPessoa>) => void }) {
  const { data: lido, isError, isLoading, refetch } = usePessoaParaEditar(id), { data: lugares = [], isError: semLugares } = useSettlements();
  const [d, setD] = useState<DadosDaPessoa | null>(id ? null : { name: nome.toUpperCase(), cpf: '', phone: '', settlement_id: '', location: '' }), [doc, setDoc] = useState<DocType>('cpf'), [falta, setFalta] = useState('');
  // O que estava escrito quando a janela abriu: a comparação é sempre com isto.
  const [antes, setAntes] = useState<DadosDaPessoa | null>(null);
  useEffect(() => { if (id && lido && !antes) { setAntes(lido); setD({ ...lido }); setDoc(detectDocType(lido.cpf)); } }, [id, lido, antes]);
  const por = (x: Partial<DadosDaPessoa>) => { setFalta(''); setD((v) => v && { ...v, ...x }); };
  const enviar = () => { if (!d || gravando) return; const e = erroNaPessoa(d, antes); setFalta(e ?? ''); if (e) return; const x: DadosDaPessoa = { name: d.name.trim().replace(/\s+/g, ' ').toUpperCase(), cpf: d.cpf?.trim() || null, phone: d.phone?.trim() || null, settlement_id: d.settlement_id || null, location: d.location?.trim() || null };
    // Na edição vai só o que mudou: não apaga o que outra pessoa guardou em outro campo.
    guardar(id && antes ? Object.fromEntries(Object.entries(x).filter(([k]) => (d[k as keyof DadosDaPessoa] ?? '') !== (antes[k as keyof DadosDaPessoa] ?? ''))) : x); };
  const campo = (k: 'name' | 'cpf' | 'phone' | 'location', t: string, x: object = {}) => <div className="mt-4 space-y-2"><Label htmlFor={`sef-${k}`} className="text-base font-bold">{t}</Label><Input id={`sef-${k}`} autoComplete="off" className="h-12 text-base" value={d?.[k] ?? ''} onChange={(e) => por({ [k]: e.target.value })} {...x} /></div>;
  return (
    <Janela aberta fechar={() => { if (!gravando) fechar(); }} de={de} titulo={id ? 'Editar dados' : 'Nova pessoa'} pe={d ? <>
      <Button type="submit" form="sef-pessoa" className="vivo-tecla text-base" disabled={gravando}>{gravando && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}Guardar</Button>
      <Button variant="outline" className="vivo-tecla text-base" disabled={gravando} onClick={fechar}>Voltar</Button>
    </> : undefined}><div className="sef-j">
      {!d ? isError ? <Falhou texto="Não foi possível carregar os dados." tentar={() => void refetch()} /> : isLoading || antes ? <Skeleton className="h-64 rounded-xl" /> : <p className="py-6 text-center">Esta pessoa não existe mais.</p> : (
        <form id="sef-pessoa" noValidate onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          {(falta || erro) && <Erro>{falta || erro}</Erro>}
          {campo('name', 'Nome completo', { onChange: (e: { target: { value: string } }) => por({ name: e.target.value.toUpperCase() }) })}
          <Escolha id="sef-doc" titulo="Documento" l={[['cpf', 'CPF'], ['cnpj', 'CNPJ']]} valor={doc} mudar={(v) => { setDoc(v as DocType); por({ cpf: formatDocument(d.cpf ?? '', v as DocType) }); }} />
          {campo('cpf', `Número do ${doc.toUpperCase()}`, { inputMode: 'numeric', placeholder: documentPlaceholder(doc), onChange: (e: { target: { value: string } }) => por({ cpf: formatDocument(e.target.value, doc) }) })}
          {campo('phone', 'Telefone', { inputMode: 'tel', placeholder: 'Se tiver' })}
          <div className="mt-4 space-y-2"><Label htmlFor="sef-lugar" className="text-base font-bold">Assentamento</Label><select id="sef-lugar" className="sef-sel w-full" value={d.settlement_id ?? ''} onChange={(e) => por({ settlement_id: e.target.value })}><option value="">Não informado</option>{(lugares as { id: string; name: string }[]).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>{semLugares && <p className="font-semibold">Os assentamentos não carregaram. O que já estava escolhido continua guardado.</p>}</div>
          {campo('location', 'Localidade', { placeholder: 'Se precisar' })}
        </form>)}
    </div></Janela>
  );
}

export interface Passando { dia: string; tipo: string; feitos: { ids: string[]; nome: string }[] }
/** Passa a folha de papel: um nome atrás do outro. Cada nome é guardado na hora. */
export function JanelaPassar({ mes, p, mudar, de, fechar, registrar, tirar, nova }: { mes: string; p: Passando; mudar: (f: (p: Passando) => Passando) => void; de: HTMLElement | null; fechar: () => void; registrar: (a: Achado, r: Registro, mesmoAssim: boolean) => Promise<Resposta>; tirar: (ids: string[]) => Promise<void>; nova: (nome: string) => void }) {
  const qc = useQueryClient(), campo = useRef<HTMLInputElement>(null), ocupado = useRef(false), hoje = diaDeHoje(), fim = fimDoMes(mes), ate = fim < hoje ? fim : hoje;
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState(''), [aviso, setAviso] = useState(''), [repetida, setRepetida] = useState<Achado | null>(null), [enviando, setEnviando] = useState(false);
  useEffect(() => { const t = setTimeout(() => setBusca(texto.trim()), 200); return () => clearTimeout(t); }, [texto]);
  const certo = p.dia.startsWith(mes) && diaValido(p.dia, hoje), { data, isPlaceholderData, isError, refetch } = useAchar(busca, p.dia, 5, certo && !!busca), vale = !!texto.trim() && busca === texto.trim() && !isPlaceholderData, l = vale ? data?.pessoas ?? [] : [];
  const fazer = async (f: () => Promise<void>) => { if (ocupado.current) return; ocupado.current = true; setEnviando(true); setAviso(''); try { await f(); } catch (e) { setAviso(`Não foi guardado. ${friendlyDbError(e)}`); } finally { ocupado.current = false; setEnviando(false); campo.current?.focus(); } };
  const por = async (a: Achado, mesmoAssim = false) => {
    setRepetida(null);
    const x = await registrar(a, { tipo: p.tipo, dia: p.dia, quantas: 1, nota: '' }, mesmoAssim);
    if (!x.ids.length) { setRepetida(a); return; }
    mudar((v) => ({ ...v, feitos: [{ ids: x.ids, nome: a.nome }, ...v.feitos] })); setTexto(''); setBusca('');
  };
  const enter = () => { const t = texto.trim(); if (t && certo) void fazer(async () => { const r = await acharAgora(qc, t, p.dia, 5), a = escolhidoNoEnter(r.pessoas); if (a) await por(a); else setAviso(r.total ? 'Há mais de uma pessoa com esse nome. Toque na certa.' : 'Ninguém com esse nome.'); }); };
  return (
    <Janela aberta fechar={fechar} de={de} titulo={`Passar a lista de ${nomeDoMes(mes).toLowerCase()}`} pe={<Button className="vivo-tecla text-base" disabled={enviando} onClick={fechar}>Terminar</Button>}><div className="sef-j">
      <Label htmlFor="sef-folha" className="mb-2 block text-base font-bold">Dia da folha</Label>
      <Input id="sef-folha" type="date" min={`${mes}-01`} max={ate} value={p.dia} onChange={(e) => { const dia = e.target.value; setRepetida(null); mudar((v) => ({ ...v, dia })); }} className="h-12 max-w-[200px] text-base" />
      {p.dia && !certo && <p className="mt-1 font-semibold text-destructive">Escolha um dia deste mês, até hoje.</p>}
      <Escolha id="sef-serv" titulo="Serviço" l={SERVICOS} valor={p.tipo} mudar={(tipo) => { setRepetida(null); mudar((v) => ({ ...v, tipo })); }} />
      <Label htmlFor="sef-prox" className={`${TITULO} block`}>Próximo nome da folha</Label>
      <Input id="sef-prox" ref={campo} autoComplete="off" disabled={!certo} placeholder={certo ? 'Digite e toque na pessoa' : 'Escolha o dia primeiro'} className="h-14 text-lg" value={texto} onChange={(e) => { setTexto(e.target.value); setAviso(''); setRepetida(null); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } }} />
      {isError && busca && <div className="mt-2"><Falhou texto="Não foi possível buscar." tentar={() => void refetch()} /></div>}
      {l.length > 0 && <ul className="sef-lst mt-2">{l.map((a) => <li key={a.id}><button type="button" disabled={enviando} onClick={() => void fazer(() => por(a))}><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{a.nome}</strong>{a.lugar && <span className="block text-[15px] text-foreground/75">{a.lugar}</span>}</span><Ver>Pôr na lista</Ver></button></li>)}</ul>}
      {vale && data?.total === 0 && <div className="sef-aviso mt-2"><p>Ninguém com esse nome.</p><button type="button" className={`${TECLA} mt-2`} onClick={() => nova(texto.trim())}><UserPlus aria-hidden className="h-5 w-5" />Cadastrar</button></div>}
      {aviso && !(vale && data?.total === 0) && <p role="alert" className="sef-aviso mt-2">{aviso}</p>}
      {repetida && <div role="alert" className="sef-aviso mt-2"><p><strong>{repetida.nome}</strong> já tem {p.tipo} neste dia.</p><button type="button" className={`${TECLA} mt-2`} disabled={enviando} onClick={() => void fazer(() => por(repetida, true))}>Pôr de novo</button></div>}
      <h3 className="mb-2 mt-6 text-[17px] font-bold" aria-live="polite">{p.feitos.length ? quantos(p.feitos.length, 'nome passado', 'nomes passados') : 'Nenhum nome passado ainda'}</h3>
      {p.feitos.length > 0 && <ol className="sef-lst">{p.feitos.map((f, i) => <li key={f.ids[0]} className="sef-feito"><span className="sef-h">{p.feitos.length - i}</span><strong className="min-w-0 flex-1 break-words">{f.nome}</strong><button type="button" className="sef-ver" disabled={enviando} aria-label={`Tirar ${f.nome}`} onClick={() => void fazer(async () => { await tirar(f.ids); mudar((v) => ({ ...v, feitos: v.feitos.filter((x) => x !== f) })); })}>Tirar</button></li>)}</ol>}
    </div></Janela>
  );
}
