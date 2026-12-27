import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowRightLeft, ExternalLink, Loader2, MessageCircle, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Janela } from '@/components/analises/Janela';
import { Falhou, TECLA } from '@/components/entregas/Pecas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useSugestoes, useUnidades } from '@/hooks/usePatrimonio';
import { usePatrimonyTransfers } from '@/hooks/useSupabaseData';
import { dataCurta, diaDeHoje, dinheiro } from '@/lib/dams';
import { ESTADOS, bens, combinam, nomeDoEstado, type Bem, type Estado, type FiltrosBens, type Mudanca } from '@/lib/patrimonio';
import { openWhatsApp } from '@/lib/phone';
import { Foto, Ver } from './Pecas';

const PARTE = 50, FORTE = 'mb-2 mt-5 text-[17px] font-bold';

/** Os bens de mesmo nome, um por um. Os sem lugar vêm primeiro. */
export function JanelaUnidades({ nome, filtros, de, fechar, abrir }: { nome: string; filtros: FiltrosBens; de: HTMLElement | null; fechar: () => void; abrir: (id: string) => void }) {
  const [limite, setLimite] = useState(PARTE), { data: d, isError, refetch, isPlaceholderData } = useUnidades(filtros, limite, true);
  return (
    <Janela aberta fechar={fechar} de={de} titulo={nome}><div className="pat-j">
      {isError && !d ? <Falhou texto="Não foi possível carregar estes bens." tentar={() => void refetch()} /> : !d ? <Skeleton className="h-64 rounded-xl" /> : !d.total ? <p className="py-6 text-center">Nenhum bem aqui agora.</p> : <>
        <p className="mb-3 text-base">{bens(d.total)}, {dinheiro(d.valor)} no total</p>
        <ul className="pat-l">{d.itens.map((b) => <li key={b.id}><button type="button" onClick={() => abrir(b.id)}><span className="min-w-0"><strong className="block">Nº {b.num}</strong><span className="block text-[15px] text-foreground/75">{b.valor === null ? 'Sem valor' : dinheiro(b.valor)}{b.estado && `, estado ${nomeDoEstado(b.estado)!.toLowerCase()}`}</span>{b.lugar ? <span className="block break-words text-[15px]">{b.lugar}</span> : <span className="pat-selo mt-1">Sem lugar</span>}</span><Ver>Ver ficha</Ver></button></li>)}</ul>
        {d.itens.length < d.total && <button type="button" className={`${TECLA} mt-3 w-full`} disabled={isPlaceholderData} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {d.total - d.itens.length})</button>}
      </>}
    </div></Janela>
  );
}

const Zap = ({ fone, nome }: { fone: string; nome: string }) => <button type="button" className="ml-2 inline-flex min-h-11 items-center gap-1 text-primary" aria-label={`Chamar ${nome} no WhatsApp`} onClick={() => openWhatsApp(fone)}><MessageCircle aria-hidden className="h-4 w-4" />WhatsApp</button>;

/** Por onde o bem passou, do mais novo ao mais antigo. */
function Historico({ bem }: { bem: string }) {
  const { data, isError, refetch } = usePatrimonyTransfers(bem);
  if (isError && !data) return <Falhou texto="Não foi possível carregar o histórico." tentar={() => void refetch()} />;
  if (!data) return <Skeleton className="h-20 rounded-xl" />;
  if (!data.length) return <p>Nenhuma mudança registrada ainda.</p>;
  return <ul className="pat-hist">{data.map((t) => <li key={t.id}><strong className="block">{dataCurta(t.transferred_at)}</strong>{t.location || 'Lugar não informado'}{t.responsible_name && <span className="block text-[15px] text-foreground/75">Com {t.responsible_name}</span>}{t.condition && <span className="block text-[15px] text-foreground/75">Estado {nomeDoEstado(t.condition)?.toLowerCase()}</span>}{t.notes && <span className="block text-[15px] text-foreground/75">{t.notes}</span>}</li>)}</ul>;
}

export function JanelaFicha({ b, maquina, de, muda, exclui, gravando, fechar, mudar, editar, baixa, excluir }: { b: Bem; maquina: string | null; de: HTMLElement | null; muda: boolean; exclui: boolean; gravando: boolean; fechar: () => void; mudar: () => void; editar: () => void; baixa: () => void; excluir: () => void }) {
  const nav = useNavigate(), fotos = [b.image_url, b.image_url_2, b.image_url_3].filter(Boolean) as string[], falta = <span className="pat-selo">Não informado</span>;
  const dados: [string, ReactNode][] = [
    ['Onde está', b.location || falta], ['Responsável', b.responsible_name ? <>{b.responsible_name}{b.responsible_phone && <Zap fone={b.responsible_phone} nome={b.responsible_name} />}</> : falta], ['Estado', nomeDoEstado(b.condition) ?? falta],
    ['Valor de compra', b.value === null ? falta : dinheiro(b.value)], ['Valor atual', b.current_value !== null && dinheiro(b.current_value)], ['Data da compra', b.acquisition_date && dataCurta(b.acquisition_date)], ['Tipo', b.category],
    ['Número estadual', b.patrimony_number_state], ['Chassi', b.chassis], ['Na Frota', maquina && <button type="button" className="inline-flex min-h-11 items-center text-right text-primary underline underline-offset-4" onClick={() => nav('/frota')}>{maquina}</button>],
    ['No mapa', b.latitude !== null && b.longitude !== null && <a className="inline-flex min-h-11 items-center gap-1.5 text-primary underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${b.latitude},${b.longitude}`}>Ver no mapa<ExternalLink aria-hidden className="h-4 w-4" /></a>],
  ];
  return (
    <Janela aberta fechar={fechar} de={de} titulo={b.name} pe={muda ? <>
      {!b.written_off && <Button className="vivo-tecla text-base" onClick={mudar}><ArrowRightLeft aria-hidden className="mr-2 h-5 w-5" />{b.location ? 'Mudar de lugar' : 'Dizer onde está'}</Button>}
      <Button variant="outline" className="vivo-tecla text-base" onClick={editar}><Pencil aria-hidden className="mr-2 h-5 w-5" />Editar dados</Button>
    </> : undefined}><div className="pat-j">
      <p className="mb-3 flex flex-wrap items-center gap-2">Nº municipal {b.patrimony_number}{b.written_off && <span className="pat-selo">Teve baixa</span>}</p>
      <div className="pat-fotos" data-q={fotos.length} style={{ '--q': fotos.length || 1 } as CSSProperties}>{fotos.length ? fotos.map((f, i) => <a key={f} href={f} target="_blank" rel="noopener noreferrer" aria-label={`Abrir a foto ${i + 1} inteira`}><Foto src={f} nome={b.name} /></a>) : <Foto src={null} nome={b.name} />}</div>
      <dl className="pat-dados mt-2">{dados.filter(([, v]) => v).map(([t, v]) => <div key={t}><dt className="shrink-0">{t}</dt><dd>{v}</dd></div>)}</dl>
      {[b.description, b.notes].filter(Boolean).map((t, i) => <p key={i} className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-muted px-4 py-3">{t}</p>)}
      <h3 className={FORTE}>Por onde passou</h3><Historico bem={b.id} />
      {muda && <div className="mt-6 flex flex-wrap gap-2.5 border-t pt-4"><button type="button" className={TECLA} disabled={gravando} onClick={baixa}>{b.written_off ? 'Desfazer a baixa' : 'Dar baixa'}</button>{exclui && <button type="button" className={`${TECLA} text-destructive`} disabled={gravando} onClick={excluir}>Excluir</button>}</div>}
    </div></Janela>
  );
}

/** Onde está, com quem e em que estado. Toca numa sugestão ou digita. */
export function JanelaMudar({ b, de, gravando, erro, fechar, guardar }: { b: Bem; de: HTMLElement | null; gravando: boolean; erro: string; fechar: () => void; guardar: (id: string, m: Mudanca) => void }) {
  const { data: s } = useSugestoes(true), hoje = diaDeHoje(), [m, setM] = useState<Mudanca>({ dia: hoje, lugar: b.location ?? '', pessoa: b.responsible_name ?? '', telefone: b.responsible_phone ?? '', estado: b.condition ?? '', nota: '' });
  // Enviar de novo a mesma coisa usa o mesmo número, e o banco não repete; se algo mudou, é outro envio.
  const envio = useRef({ id: '', texto: '' }), pessoas = s?.pessoas ?? [], lugares = s?.lugares ?? [];
  const por = (x: Partial<Mudanca>) => setM((a) => ({ ...a, ...x })), sugeridos = combinam(lugares, m.lugar === b.location ? '' : m.lugar, (x) => x), conhecidas = combinam(pessoas, m.pessoa === b.responsible_name ? '' : m.pessoa, (x) => x.nome);
  const igual = m.lugar.trim() === (b.location ?? '') && m.pessoa.trim() === (b.responsible_name ?? '') && m.telefone.trim() === (b.responsible_phone ?? '') && m.estado === (b.condition ?? '') && !m.nota.trim(), vazio = !m.lugar.trim() && !m.pessoa.trim() && !m.estado;
  const enviar = () => { const texto = JSON.stringify(m); if (envio.current.texto !== texto) envio.current = { id: crypto.randomUUID(), texto }; guardar(envio.current.id, m); };
  const campo = (id: keyof Mudanca, nome: string, x: object = {}) => <div className="mt-5 space-y-2"><Label htmlFor={`pat-${id}`} className="text-base font-bold">{nome}</Label><Input id={`pat-${id}`} autoComplete="off" className="h-12 text-base" value={m[id]} onChange={(e) => por({ [id]: e.target.value })} {...x} /></div>;
  return (
    <Janela aberta fechar={() => { if (!gravando) fechar(); }} de={de} titulo={b.name} pe={<>
      <Button className="vivo-tecla text-base" disabled={gravando || igual || vazio || !m.dia} onClick={enviar}>{gravando && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}Guardar</Button>
      <Button variant="outline" className="vivo-tecla text-base" disabled={gravando} onClick={fechar}>Voltar</Button>
    </>}><div className="pat-j">
      {erro && <p role="alert" className="mb-1 rounded-xl border-[1.5px] border-destructive p-3 font-semibold">{erro}</p>}
      {campo('lugar', 'Onde está?', { placeholder: 'Nome do lugar' })}
      {sugeridos.length > 0 && <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Lugares já usados">{sugeridos.map((l) => <button key={l} type="button" className="pat-op" onClick={() => por({ lugar: l })}>{l}</button>)}</div>}
      {campo('pessoa', 'Quem responde por ele?', { placeholder: 'Nome da pessoa', onChange: (e: { target: { value: string } }) => { const nome = e.target.value; por({ pessoa: nome, ...(pessoas.some((p) => p.telefone && p.telefone === m.telefone) || !nome ? { telefone: '' } : {}) }); } })}
      {conhecidas.length > 0 && <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Pessoas já usadas">{conhecidas.map((p) => <button key={p.nome} type="button" className="pat-op" onClick={() => por({ pessoa: p.nome, telefone: p.telefone ?? '' })}>{p.nome}</button>)}</div>}
      {m.pessoa.trim() && campo('telefone', 'WhatsApp da pessoa', { inputMode: 'tel', placeholder: 'Se tiver' })}
      <p className="mb-2 mt-5 font-bold" id="pat-estado">Em que estado está?</p><div className="flex flex-wrap gap-2" role="group" aria-labelledby="pat-estado">{ESTADOS.map(([v, t]) => <button key={v} type="button" className="pat-op" aria-pressed={m.estado === v} onClick={() => por({ estado: (m.estado === v ? '' : v) as Estado | '' })}>{t}</button>)}</div>
      {campo('dia', 'Data', { type: 'date', max: hoje })}
      {campo('nota', 'Observação', { placeholder: 'Se precisar' })}
    </div></Janela>
  );
}
