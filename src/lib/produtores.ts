// Produtores: situação de cada um, medidas de cada atendimento e a soma do histórico.
import { damAtrasada, damEmRevisao, pagoNoPosto, postoEmRevisao, temPosto } from '@/lib/damUtils';
import { normalizeText } from '@/lib/text';

export interface Produtor {
  id: string; nome: string; telefone: string | null; lugar: string | null; gleba: string | null; localidade: string | null;
  aberto: { estado: string; servico: string | null } | null; abertos: number; ultimo_ano: number | null; entrega: boolean; sem_historico: boolean;
}
export type Quadro = 'esperando' | 'no_ano' | 'nunca';
export interface Lista { total: number; quadros: Record<'todos' | Quadro, number>; itens: Produtor[] }
export interface Filtros { busca?: string; assentamento?: string; gleba?: string; distribui?: string; quadro?: string; ordem?: 'novos'; ids?: string[] }

export const DESTINOS = [{ id: 'mercados', nome: 'Mercados' }, { id: 'feiras', nome: 'Feiras' }, { id: 'pnae', nome: 'PNAE' }, { id: 'consumo_proprio', nome: 'Consumo próprio' }, { id: 'outro', nome: 'Outro' }];
export const destinos = (d: string[] | null | undefined, outro?: string | null) => DESTINOS.filter((x) => d?.includes(x.id)).map((x) => (x.id === 'outro' && outro ? outro : x.nome));

const ABERTOS: Record<string, [string, string]> = { in_progress: ['Em execução', 'azul'], proximo: ['Próximo', 'lilas'], pending: ['Esperando', 'ambar'] };
/** O que o cartão diz sobre o produtor, em uma etiqueta. */
export function situacao(p: Produtor, ano = new Date().getFullYear()): { texto: string; tom: string } {
  const [nome, tom] = (p.aberto && ABERTOS[p.aberto.estado]) ?? [];
  if (nome && tom) return { texto: `${nome}: ${p.aberto?.servico ?? 'serviço'}${p.abertos > 1 ? ` e mais ${p.abertos - 1}` : ''}`, tom };
  if (p.ultimo_ano) return { texto: p.ultimo_ano === ano ? 'Atendido no ano' : `Atendido em ${p.ultimo_ano}`, tom: p.ultimo_ano === ano ? 'verde' : 'cinza' };
  return p.entrega ? { texto: 'Só recebeu entrega', tom: 'verde' } : { texto: 'Nunca atendido', tom: 'cinza' };
}

/** Parte o nome em volta do que foi digitado, sem se importar com acento. */
export function realcar(nome: string, busca: string): [string, string, string] {
  const q = normalizeText(busca.trim()), letras = [...nome], simples = letras.map(normalizeText);
  const k = q ? simples.join('').indexOf(q) : -1;
  if (k < 0) return [nome, '', ''];
  let conta = 0, i = 0;
  while (conta < k) conta += simples[i++].length;
  let f = i, n = 0;
  while (n < q.length) n += simples[f++].length;
  return [letras.slice(0, i).join(''), letras.slice(i, f).join(''), letras.slice(f).join('')];
}

// ── Medidas ────────────────────────────────────────────────────────────────
export interface Medida { valor: number; unidade: string }
interface Regra { campo: string; unidade: string; /** Todo serviço finalizado desse grupo deveria ter. */ sempre?: boolean }
const AREA: Regra = { campo: 'worked_area', unidade: 'ha' }, HORAS: Regra = { campo: 'worked_hours', unidade: 'h' }, LITROS: Regra = { campo: 'fuel_liters', unidade: 'l' };
const sempre = (r: Regra): Regra => ({ ...r, sempre: true });
const MEDE: Record<string, Regra[]> = {
  patrulha_mecanizada: [sempre(AREA), sempre(HORAS), LITROS],
  calcario: [{ campo: 'limestone_quantity', unidade: 't', sempre: true }, AREA, LITROS],
  logistica_insumos: [{ campo: 'input_quantity', unidade: 't', sempre: true }, AREA, HORAS, LITROS],
};
const NOMES: Record<string, [string, string]> = { ha: ['hectare', 'hectares'], h: ['hora', 'horas'], l: ['litro', 'litros'], t: ['tonelada', 'toneladas'], unidade: ['unidade', 'unidades'], un: ['unidade', 'unidades'], kg: ['kg', 'kg'] };
export const nomeDaUnidade = (u: string, n = 2) => NOMES[u]?.[Math.abs(n) < 2 ? 0 : 1] ?? u;
export const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export const escrever = (m: Medida) => `${numero(m.valor)} ${nomeDaUnidade(m.unidade, m.valor)}`;
const O_QUE: Record<string, string> = { ha: 'área', h: 'horas', t: 'quantidade' };

export type Estado = 'completed' | 'in_progress' | 'proximo' | 'pending' | 'cancelled';
export interface Passo {
  id: string; tipo: 'atendimento' | 'entrega'; nome: string; estado: Estado; dia: string; lugar: string | null; medidas: Medida[]; lotes: string[]; falta: string[]; pagamento: { texto: string; alerta: boolean } | null;
}

/** Dia no horário do aparelho. Aceita data pura e data com hora. */
export function diaLocal(v: string | null | undefined): string {
  if (!v) return '';
  if (v.length <= 10) return v;
  const d = new Date(v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));
  return Number.isNaN(+d) ? v.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Tem comunicado ou DAM e ainda não pagou de jeito nenhum. Mesma regra do atraso, sem o prazo. */
export const damAPagar = (s: any) => s.status !== 'cancelled' && !!(s.dam_issued || s.comunicado_emitido) && !s.dam_paid && !temPosto(s) && !damEmRevisao(s);

function pagamento(s: any, comValores: boolean): Passo['pagamento'] {
  if (comValores && s.restituicao_status === 'pendente') return { texto: 'Devolução da DAM pendente', alerta: true };
  if (comValores && s.restituicao_status === 'confirmada') return { texto: 'DAM devolvida', alerta: false };
  if (s.dam_paid) return { texto: 'DAM paga', alerta: false };
  if (postoEmRevisao(s) || damEmRevisao(s)) return { texto: 'Pagamento falta confirmar', alerta: true };
  if (pagoNoPosto(s)) return { texto: 'Pago no posto', alerta: false };
  if (s.status === 'cancelled') return null;
  if (damAtrasada(s)) return { texto: 'DAM em atraso', alerta: true };
  return s.dam_issued ? { texto: 'DAM a pagar', alerta: false } : s.comunicado_emitido ? { texto: 'Comunicado emitido', alerta: false } : null;
}

/** Atendimentos e entregas em uma lista só, do mais novo para o mais antigo. */
export function historico(servicos: any[], entregas: any[], comValores: boolean): Passo[] {
  const s = servicos.map((x): Passo => {
    const feito = x.status === 'completed', regras = MEDE[x.demand_types?.category] ?? [AREA, HORAS], tem = (r: Regra) => Number(x[r.campo]) > 0;
    return {
      id: x.id, tipo: 'atendimento', nome: x.demand_types?.name ?? 'Atendimento', estado: x.status, dia: diaLocal((feito ? x.completed_at : x.status === 'cancelled' ? x.cancelled_at : null) ?? x.scheduled_date),
      lugar: x.property ? [x.property.name, x.settlements?.name, x.property.location_name].filter(Boolean).join(', ') : null,
      medidas: x.status === 'cancelled' ? [] : regras.filter(tem).map((r) => ({ valor: Number(x[r.campo]), unidade: r.unidade })), lotes: [],
      falta: feito ? regras.filter((r) => r.sempre && !tem(r)).map((r) => O_QUE[r.unidade]) : [], pagamento: pagamento(x, comValores),
    };
  });
  const e = entregas.map((x): Passo => {
    const itens = (x.delivery_items ?? []) as any[], feita = x.status === 'completed';
    const medidas = itens.length ? itens.map((i) => ({ valor: Number(i.quantity) || 0, unidade: i.delivery_lots?.unit || 'unidade' })) : [{ valor: Number(x.quantity) || 0, unidade: 'unidade' }];
    return { id: x.id, tipo: 'entrega', nome: x.demand_types?.name ?? 'Entrega', estado: feita ? 'completed' : x.status === 'cancelled' ? 'cancelled' : 'pending', dia: diaLocal((feita ? x.completed_at : null) ?? x.scheduled_date ?? x.created_at), lugar: null,
      medidas: x.status === 'cancelled' ? [] : juntar(medidas), lotes: [...new Set(itens.map((i) => i.delivery_lots?.name).filter(Boolean))] as string[], falta: [], pagamento: null };
  });
  return [...s, ...e].sort((a, b) => b.dia.localeCompare(a.dia) || a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id));
}

const ORDEM = ['ha', 'h', 't', 'l'], posicao = (u: string) => (ORDEM.indexOf(u) + 1 || 9);
/** Soma o que tem a mesma unidade. Em centésimos, para 0,1 + 0,2 dar 0,3. */
export function juntar(l: Medida[]): Medida[] {
  const m = new Map<string, number>();
  l.forEach((x) => { const u = x.unidade === 'un' ? 'unidade' : x.unidade; m.set(u, (m.get(u) ?? 0) + Math.round(x.valor * 100)); });
  return [...m].filter(([, v]) => v > 0).map(([unidade, v]) => ({ unidade, valor: v / 100 })).sort((a, b) => posicao(a.unidade) - posicao(b.unidade));
}

export interface Grupo { nome: string; tipo: Passo['tipo']; vezes: number; medidas: Medida[] }
export interface Soma { vezes: number; total: Medida[]; grupos: Grupo[]; faltam: { oque: string; n: number }[] }
/** Soma só o que foi finalizado. Entregas ficam por item: mudas não se somam com horas. */
export function somar(passos: Passo[]): Soma {
  const feitos = passos.filter((p) => p.estado === 'completed'), grupos = new Map<string, Passo[]>();
  feitos.forEach((p) => grupos.set(p.tipo + p.nome, [...(grupos.get(p.tipo + p.nome) ?? []), p]));
  const faltas = new Map<string, number>();
  feitos.forEach((p) => p.falta.forEach((f) => faltas.set(f, (faltas.get(f) ?? 0) + 1)));
  return {
    vezes: feitos.length, total: juntar(feitos.filter((p) => p.tipo === 'atendimento').flatMap((p) => p.medidas)),
    grupos: [...grupos.values()].map((l) => ({ nome: l[0].nome, tipo: l[0].tipo, vezes: l.length, medidas: juntar(l.flatMap((p) => p.medidas)) })).sort((a, b) => a.tipo.localeCompare(b.tipo) || b.vezes - a.vezes || a.nome.localeCompare(b.nome)),
    faltam: [...faltas].map(([oque, n]) => ({ oque, n })),
  };
}

// ── Cadastro ───────────────────────────────────────────────────────────────
const numeroOuNada = (v: unknown) => { const t = String(v ?? '').trim().replace(',', '.'); return t && Number.isFinite(Number(t)) ? Number(t) : null; };
const digitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');
/** O cadastro como o formulário mostra. */
export const paraFormulario = (p: any) => ({
  id: p.id, name: p.name ?? '', cpf: p.cpf ?? '', phone: p.phone ?? '', settlementId: p.settlement_id ?? '', glebaId: p.gleba_id ?? '', locationId: p.location_id ?? '', locationName: p.location_name || p.locations?.name || '',
  latitude: p.latitude, longitude: p.longitude, caf: p.caf ?? '', distribui: (p.distribui ?? []) as string[], distribuiOutro: p.distribui_outro ?? '', demandTypeIds: [] as string[], createdAt: new Date(p.created_at || Date.now()),
});
/** Do formulário para o banco. Ao editar, vai só o que mudou: nada se apaga sem querer. */
export function paraBanco(d: any, antes?: ReturnType<typeof paraFormulario> | null): Record<string, unknown> {
  const linha = (x: any) => {
    const vai = DESTINOS.map((y) => y.id).filter((y) => x.distribui?.includes(y));
    return {
      name: String(x.name ?? '').trim().replace(/\s+/g, ' ').toUpperCase(), cpf: digitos(x.cpf), phone: x.phone || null, settlement_id: x.settlementId || null, gleba_id: x.glebaId || null, location_name: String(x.locationName ?? '').trim().toUpperCase() || null,
      latitude: numeroOuNada(x.latitude), longitude: numeroOuNada(x.longitude), caf: String(x.caf ?? '').trim() || null, distribui: vai.length ? vai : null, distribui_outro: (vai.includes('outro') && String(x.distribuiOutro ?? '').trim()) || null,
    } as Record<string, unknown>;
  };
  const novo = linha(d), velho = antes ? linha(antes) : null;
  const vai = velho ? Object.fromEntries(Object.entries(novo).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(velho[k]))) : novo;
  if ('cpf' in vai) vai.cpf = d.cpf;
  return vai;
}

// ── Abertos por último (só neste aparelho, só o código do cadastro) ────────
const ABERTOS_ANTES = 'siscampo:produtores:abertos';
export function lerAbertos(): string[] {
  try { const l = JSON.parse(localStorage.getItem(ABERTOS_ANTES) ?? '[]'); return Array.isArray(l) ? l.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 6) : []; } catch { return []; }
}
export function guardarAberto(id: string, tirar = false): string[] {
  const l = [...(tirar ? [] : [id]), ...lerAbertos().filter((x) => x !== id)].slice(0, 6);
  try { localStorage.setItem(ABERTOS_ANTES, JSON.stringify(l)); } catch { /* sem armazenamento: só não lembra */ }
  return l;
}
