/** Regras da tela Colaboradores: quem é quem, quem está ativo e o que cada um tem para fazer. */
export type Grupo = 'equipe' | 'operador' | 'tecnico' | 'motorista' | 'indica';
export const GRUPOS: { id: Grupo; nome: string; um: string }[] = [
  { id: 'equipe', nome: 'Equipe interna', um: 'Equipe interna' }, { id: 'operador', nome: 'Operadores', um: 'Operador' },
  { id: 'tecnico', nome: 'Responsáveis técnicos', um: 'Responsável técnico' }, { id: 'motorista', nome: 'Motoristas', um: 'Motorista' },
  { id: 'indica', nome: 'Indicações', um: 'Quem indica' },
];

export interface Numeros { feitos: number; execucao: number; esperando: number; cancelados: number; horas: number; dias: number; lugares: number; ultimo: string | null; tipos: { nome: string; total: number }[] }
export type Resumo = Record<'operadores' | 'tecnicos' | 'indicadores', Record<string, Numeros>>;
export interface Indicador {
  id: string; nome: string; funcao: string; cargo: string | null; partido: string | null; telefone: string | null; email: string | null; nascimento: string | null;
  naturalidade: string | null; biografia: string | null; link: string | null; foto_url: string | null; is_active: boolean;
}
/** Uma pessoa da lista. `original` é o registro de onde ela veio, para os formulários. */
export interface Pessoa { chave: string; id: string; grupo: Grupo; nome: string; funcao: string; email: string | null; documento: string | null; foto: string | null; ativo: boolean; numeros: Numeros | null; original: any }
export type Situacao = 'ativos' | 'desativados' | 'parados';

export const ZERADO: Numeros = { feitos: 0, execucao: 0, esperando: 0, cancelados: 0, horas: 0, dias: 0, lugares: 0, ultimo: null, tipos: [] };
export const emAberto = (n: Numeros | null) => (n ? n.execucao + n.esperando : 0);
export const indicacoes = (n: Numeros | null) => (n ? n.feitos + n.execucao + n.esperando + n.cancelados : 0);
/** Desativado que ainda tem serviço em aberto: alguém precisa assumir. */
export const servicosParados = (p: Pessoa) => (p.grupo === 'operador' && !p.ativo ? emAberto(p.numeros) : 0);

export interface Origem { admins: any[]; operadores: any[]; tecnicos: any[]; motoristas: any[]; indicadores: Indicador[]; perfis?: Map<string, any>; resumo?: Resumo }
export function montarPessoas({ admins, operadores, tecnicos, motoristas, indicadores, perfis, resumo }: Origem): Pessoa[] {
  const nova = (grupo: Grupo, o: any, x: Partial<Pessoa>): Pessoa => ({ chave: `${grupo}:${o.id}`, id: o.id, grupo, nome: o.name ?? o.nome ?? 'Sem nome', funcao: '', email: o.email ?? null, documento: null, foto: null, ativo: o.is_active ?? true, numeros: null, original: o, ...x });
  // Ativos primeiro, em ordem alfabética. A equipe interna já vem na ordem dos cargos.
  const ordena = (l: Pessoa[]) => l.sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const num = (qual: keyof Resumo, id: string) => (resumo ? resumo[qual][id] ?? ZERADO : null);
  return [
    ...admins.map((a) => nova('equipe', a, { funcao: a.jobTitle || 'Equipe interna', documento: a.cpf ?? null, foto: a.avatarUrl ?? null })),
    ...ordena(operadores.map((o) => nova('operador', o, { funcao: 'Operador', documento: perfis?.get(o.id)?.cpf ?? null, foto: perfis?.get(o.id)?.avatarUrl ?? null, numeros: num('operadores', o.id) }))),
    ...ordena(tecnicos.map((t) => nova('tecnico', t, { funcao: t.cargo || 'Responsável técnico', documento: t.cpf ?? null, foto: t.photo_url ?? null, numeros: num('tecnicos', t.id) }))),
    ...ordena(motoristas.map((m) => nova('motorista', m, { funcao: 'Motorista', foto: perfis?.get(m.id)?.avatarUrl ?? null }))),
    ...ordena(indicadores.map((i) => nova('indica', i, { funcao: [i.cargo || i.funcao, i.partido].filter(Boolean).join(', '), foto: i.foto_url, numeros: num('indicadores', i.id) }))),
  ];
}

const simples = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const naSituacao = (p: Pessoa, s: Situacao | null) => !s || (s === 'ativos' ? p.ativo : s === 'desativados' ? !p.ativo : servicosParados(p) > 0);
/** Sem grupo, mostra todos os colaboradores; quem indica fica na aba própria. */
export const doGrupo = (l: Pessoa[], g: Grupo | null) => l.filter((p) => (g ? p.grupo === g : p.grupo !== 'indica'));
export const procurar = (l: Pessoa[], busca: string) => { const t = simples(busca); return t ? l.filter((p) => simples(`${p.nome} ${p.funcao}`).includes(t)) : l; };

export function somaIndicacoes(l: Pessoa[]) {
  const s = (f: (n: Numeros) => number) => l.reduce((t, p) => t + (p.numeros ? f(p.numeros) : 0), 0);
  return { total: s(indicacoes), feitos: s((n) => n.feitos), execucao: s((n) => n.execucao), esperando: s((n) => n.esperando), cancelados: s((n) => n.cancelados) };
}
export const iniciais = (nome: string) => { const p = nome.trim().split(/\s+/); return ((p[0]?.[0] ?? '') + (p.length > 1 ? p.at(-1)![0] : '')).toUpperCase(); };
export function idade(nascimento: string | null, hoje = new Date()): number | null {
  if (!nascimento) return null;
  const [a, m, d] = nascimento.split('-').map(Number), fez = hoje.getMonth() + 1 > m || (hoje.getMonth() + 1 === m && hoje.getDate() >= d);
  return hoje.getFullYear() - a - (fez ? 0 : 1);
}
/** Só números, com o 55 na frente. Vazio quando não dá um telefone de verdade. */
export function paraWhatsApp(telefone: string | null): string {
  const n = (telefone ?? '').replace(/\D/g, '');
  return n.length === 10 || n.length === 11 ? `55${n}` : n.length >= 12 && n.startsWith('55') ? n : '';
}
