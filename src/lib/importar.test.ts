/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import * as X from 'xlsx';
// Os CPFs daqui são impossíveis de propósito: vale o que tem 11 números e começa com 000000.
vi.mock('@/lib/documents', async (o) => ({ ...(await o<any>()), isValidDocument: (v: string) => /^0{6}\d{5}$/.test(v.replace(/\D/g, '')) }));
import { AGENDADA, ASSIM, FORA, OUTRA, lerDia, lerNumero, lerPlanilha, paraConferir, resolver, SEM, type Achado, type Linha } from './importar';
import { COLUMN_DEFS } from '@/utils/importTemplate';

const HOJE = '2026-12-27', T = COLUMN_DEFS.map((c) => c.header);
const L = { servicos: [{ id: 'grade', name: 'Grade' }, { id: 'pa', name: 'Pá Carregadeira' }, { id: 'velho', name: 'Serviço Velho', ativo: false }], assentamentos: [{ id: 'bv', name: 'Boa Vista' }, { id: 'nh', name: 'Novo Horizonte' }], maquinas: [], operadores: [{ id: 'op', name: 'Nilo Exemplo' }], tecnicos: [] };
const li = (n: number, x: Partial<Linha> = {}): Linha => ({ ...Object.fromEntries(COLUMN_DEFS.map((c) => [c.field, ''])), n, producerName: 'Marta Prado', demandTypeName: 'grade', statusLabel: 'Pendente', scheduledDate: '2026-12-01', ...x }) as Linha;
const ac = (n: number, x: Partial<Achado> = {}): Achado => ({ n, id: 'p1', nome: 'Marta Prado', por: 'nome', ja: 0, ...x });
const faz = (l: Linha[], r = {}, a: Achado[] = l.map((x) => ac(x.n))) => resolver(l, r, L, a, HOJE);
const estados = (x: ReturnType<typeof faz>) => x.prontas.map((p) => p.estado).join(' ');
const arquivo = (linhas: unknown[][], o: object = {}) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(linhas, o), 'Atendimentos'); return X.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer; };

describe('ler a planilha', () => {
  it('datas: número do Excel, texto e o que não existe', () => {
    expect([lerDia(46357), lerDia(46356.99976), lerDia(46357.9), lerDia('1/12/2026'), lerDia('2026-12-01'), lerDia('31/02/2026'), lerDia(''), lerDia(44895, true)]).toEqual(['2026-12-01', '2026-12-01', '2026-12-01', '2026-12-01', '2026-12-01', '31/02/2026', '', '2026-12-01']);
  });
  it('números com vírgula e ponto', () => expect(['2,5', '1.234,5', '3.75', 'dois', '-1'].map(lerNumero)).toEqual([2.5, 1234.5, 3.75, null, null]));
  it('mantém o número da linha do Excel, pula o exemplo e as vazias', async () => {
    const l = await lerPlanilha(arquivo([['MODELO'], T, ['EXEMPLO: João'], [], ['Marta', 123, null, null, null, 'Grade', 'Pendente', null, new Date(Date.UTC(2026, 11, 31))].concat([]), [null, null]], { UTC: true }));
    expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ n: 5, producerName: 'Marta', cpf: '123', demandTypeName: 'Grade' }); expect(l[0].scheduledDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it.each([[[['Nome']], /coluna "Produtor"/], [[['Produtor', 'Status']], /Falta a coluna "Tipo de Serviço" e "Data Agendamento"/], [[T], /nenhuma linha/], [[T, ...Array.from({ length: 1001 }, () => ['a'])], /1\.001 linhas/]])('recusa com explicação %#', async (linhas, erro) => { await expect(lerPlanilha(arquivo(linhas as unknown[][]))).rejects.toThrow(erro as RegExp); });
});

describe('dúvidas', () => {
  it('linha certa entra sem pergunta, com o que o banco precisa', () => {
    const x = faz([li(3, { workedArea: '2,5', damPaid: 'Sim', settlementName: 'boa vista', operatorName: 'NILO EXEMPLO' })]);
    expect(x.duvidas).toEqual([]); expect(x.prontas[0].envio).toMatchObject({ n: 3, produtor: 'p1', cpf: null, servico: 'grade', assentamento: 'bv', operador: 'op', dia: '2026-12-01', situacao: 'pending', area: 2.5, dam_paga: true, mesmo_assim: false });
  });
  it('uma resposta arruma todas as linhas iguais, e o banco é perguntado de novo', () => {
    const l = [li(3, { demandTypeName: 'Grede' }), li(4, { demandTypeName: 'GREDE', scheduledDate: '2026-12-02' })], x = faz(l), d = x.duvidas[0];
    expect(estados(x)).toBe('erro erro'); expect(d).toMatchObject({ linhas: [3, 4], quem: ['Marta Prado'], resposta: null }); expect(d.opcoes![0]).toEqual({ v: 'grade', t: 'Grade' }); expect(d.lista!.map((s) => s.id)).toEqual(['grade', 'pa']);
    expect(estados(faz(l, { [d.chave]: 'grade' }))).toBe('ok ok'); expect(paraConferir(l, {}, L, HOJE)[0].servico).toBeNull(); expect(paraConferir(l, { [d.chave]: 'grade' }, L, HOJE)[0].servico).toBe('grade');
  });
  it('nome parecido entra, mas aparece para conferir', () => { const x = faz([li(3, { demandTypeName: 'Pá Carregadeira grande' })]); expect(estados(x)).toBe('ok'); expect(x.duvidas[0].resposta).toBe('pa'); });
  it('data impossível, ano errado e finalização no futuro não entram', () => {
    const x = faz([li(3, { scheduledDate: '31/02/2026' }), li(4, { scheduledDate: '0026-05-01' }), li(5, { statusLabel: 'Finalizado', completedDate: '2026-12-28' })]);
    expect(estados(x)).toBe('erro erro erro'); expect(x.duvidas.map((d) => d.titulo)).toEqual(['A data do agendamento "31/02/2026" não existe', 'O ano da data do agendamento parece errado: 01/05/0026', 'A data em que terminou 28/12/2026 ainda não chegou']);
    expect(estados(faz([li(3, { scheduledDate: '31/02/2026' })], { 'scheduledDate:31/02/2026': '2026-02-28' }))).toBe('ok');
  });
  it('finalizado sem data: avisa e deixa usar a agendada', () => { const l = [li(3, { statusLabel: 'Realizado' })]; expect(estados(faz(l))).toBe('aviso'); expect(faz(l, { semfim: AGENDADA }).prontas[0].envio).toMatchObject({ finalizado: '2026-12-01' }); expect(estados(faz(l, { semfim: SEM }))).toBe('ok'); });
  it('assentamento que não existe entra sem ele, se ninguém responder', () => { const x = faz([li(3, { settlementName: 'Outro Lugar Longe' })]); expect(estados(x)).toBe('aviso'); expect(x.prontas[0].envio!.assentamento).toBeNull(); });
});

describe('produtor', () => {
  const nao = [ac(3, { id: null, nome: null, por: null })];
  it('novo sem CPF pede o CPF; com CPF, será criado', () => {
    const l = [li(3)], x = faz(l, {}, nao); expect(estados(x)).toBe('erro'); expect(x.duvidas[0]).toMatchObject({ campo: 'cpf', titulo: 'Falta o CPF de Marta Prado' });
    const y = faz(l, { [x.duvidas[0].chave]: '00000004801' }, nao); expect(y.prontas[0]).toMatchObject({ estado: 'ok', novo: '00000004801' }); expect(y.duvidas[0].resposta).toBe('00000004801');
  });
  it('CPF errado é dito; zero que o Excel comeu é devolvido', () => { expect(faz([li(3, { cpf: '99' })], {}, nao).duvidas[0].titulo).toBe('O CPF de Marta Prado está errado'); expect(paraConferir([li(3, { cpf: '0000004801' })], {}, L, HOJE)[0].cpf).toBe('00000004801'); });
  it('CPF de outra pessoa não passa calado', () => { const l = [li(3, { cpf: '00000004801' })], a = [ac(3, { por: 'cpf', nome: 'Otávio Lins' })], x = faz(l, {}, a); expect(estados(x)).toBe('erro'); expect(x.duvidas[0].titulo).toBe('Este CPF é de Otávio Lins no cadastro'); expect(estados(faz(l, { [x.duvidas[0].chave]: FORA }, a))).toBe('fora'); expect(estados(faz(l, {}, [ac(3, { por: 'cpf', nome: 'Marta S. Prado' })]))).toBe('ok'); });
  it('mesmo nome com outro CPF: pergunta quem é', () => { const l = [li(3, { cpf: '00000004801' })], c = faz(l).duvidas[0].chave; expect(estados(faz(l))).toBe('erro'); expect(faz(l, { [c]: 'sim' }).prontas[0].envio).toMatchObject({ produtor: 'p1', cpf: null }); expect(faz(l, { [c]: OUTRA }).prontas[0].envio).toMatchObject({ produtor: null, cpf: '00000004801' }); });
});

describe('repetidos', () => {
  it('na planilha e no sistema ficam de fora, até alguém dizer que entram', () => {
    const l = [li(3), li(4), li(5, { scheduledDate: '2026-12-09' })], a = [ac(3), ac(4), ac(5, { ja: 1 })], x = faz(l, {}, a);
    expect(estados(x)).toBe('ok fora fora'); expect(x.duvidas.map((d) => [d.titulo, d.linhas])).toEqual([['Repete a linha 3', [4]], ['Já estão no Siscampo', [5]]]);
    const y = faz(l, { 'igual:3': ASSIM, ja: ASSIM }, a); expect(estados(y)).toBe('ok ok ok'); expect(y.prontas.map((p) => p.envio!.mesmo_assim)).toEqual([false, true, true]);
  });
  it('linha que já fica de fora não derruba a outra igual', () => { const x = faz([li(3, { statusLabel: 'xis' }), li(4)]); expect(estados(x)).toBe('erro ok'); });
  it('mil linhas com nomes diferentes em menos de 1,5 s', () => { const l = Array.from({ length: 1000 }, (_, i) => li(i + 3, { producerName: 'P ' + i, demandTypeName: 'Gradx ' + i, settlementName: 'Vila ' + i })), t = performance.now(); faz(l); expect(performance.now() - t).toBeLessThan(1500); });
});
