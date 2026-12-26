import { beforeEach, describe, expect, it } from 'vitest';
import { damAPagar, destinos, diaLocal, escrever, guardarAberto, historico, juntar, lerAbertos, paraBanco, paraFormulario, realcar, situacao, somar, type Produtor } from './produtores';

const P = (x: Partial<Produtor> = {}): Produtor => ({ id: '1', nome: 'ANA', telefone: null, lugar: null, gleba: null, localidade: null, aberto: null, abertos: 0, ultimo_ano: null, entrega: false, sem_historico: false, ...x });
let n = 0;
const S = (nome: string, category: string, x = {}) => ({ id: `s${++n}`, status: 'completed', scheduled_date: '2026-03-01', completed_at: '2026-03-10T15:00:00+00:00', demand_types: { name: nome, category }, ...x });
const E = (nome: string, x = {}) => ({ id: `e${++n}`, status: 'completed', created_at: '2026-02-01T15:00:00+00:00', completed_at: '2026-02-05T15:00:00+00:00', demand_types: { name: nome, category: 'entregas' }, delivery_items: [], quantity: null, ...x });

describe('situação do produtor', () => {
  it('o que está aberto vem antes do que já passou', () => {
    expect(situacao(P({ aberto: { estado: 'in_progress', servico: 'PC' }, abertos: 1, ultimo_ano: 2026 }), 2026)).toEqual({ texto: 'Em execução: PC', tom: 'azul' });
    expect(situacao(P({ aberto: { estado: 'pending', servico: 'Grade' }, abertos: 3 }), 2026).texto).toBe('Esperando: Grade e mais 2');
    expect(situacao(P({ ultimo_ano: 2026 }), 2026).texto).toBe('Atendido no ano');
    expect(situacao(P({ ultimo_ano: 2025 }), 2026).texto).toBe('Atendido em 2025');
    expect(situacao(P({ entrega: true }), 2026).texto).toBe('Só recebeu entrega');
    expect(situacao(P(), 2026).texto).toBe('Nunca atendido');
  });
  it('acende no nome o que foi digitado, mesmo sem acento', () => {
    expect(realcar('JOSÉ DA CONCEIÇÃO', 'conceicao')).toEqual(['JOSÉ DA ', 'CONCEIÇÃO', '']);
    expect(realcar('JOSÉ', 'jose')).toEqual(['', 'JOSÉ', '']);
    expect(realcar('ANA', '123')).toEqual(['ANA', '', '']);
    expect(realcar('ANA', '')).toEqual(['ANA', '', '']);
  });
});

describe('medidas e soma', () => {
  const pc = (area: number | null, horas: number | null, x = {}) => S('PC', 'patrulha_mecanizada', { worked_area: area, worked_hours: horas, ...x });
  it('cada tipo de serviço mostra a medida dele', () => {
    const m = (x: any) => historico([x], [], true)[0].medidas.map(escrever);
    expect(m(pc(2.5, 5, { fuel_liters: 40 }))).toEqual(['2,5 hectares', '5 horas', '40 litros']);
    expect(m(S('Calcário', 'calcario', { limestone_quantity: 12, worked_area: 6 }))).toEqual(['12 toneladas', '6 hectares']);
    expect(m(S('Insumos', 'logistica_insumos', { input_quantity: 1, worked_hours: 1 }))).toEqual(['1 tonelada', '1 hora']);
    expect(m(S('Visita', 'assistencia_tecnica', {}))).toEqual([]);
    expect(m(pc(3, 4, { status: 'cancelled', cancelled_at: '2026-03-02T12:00:00Z' }))).toEqual([]);
  });
  it('soma só o finalizado, por serviço e no total, e diz o que ficou sem anotar', () => {
    const l = historico([pc(0.1, 5), pc(0.2, null), S('Grade', 'patrulha_mecanizada', { worked_area: '3', worked_hours: '2.5' }), pc(9, 9, { status: 'cancelled' }), pc(7, 7, { status: 'pending', completed_at: null })],
      [E('Mudas de Açaí', { delivery_items: [{ quantity: 40, delivery_lots: { name: 'Lote 1', unit: 'unidade' } }, { quantity: 20, delivery_lots: { name: 'Lote 2', unit: 'un' } }] }), E('Alevinos', { quantity: 500 }), E('Alevinos', { quantity: 90, status: 'pending', completed_at: null })], true);
    const s = somar(l);
    expect(s.vezes).toBe(5);
    expect(s.total.map(escrever)).toEqual(['3,3 hectares', '7,5 horas']);
    expect(s.grupos.map((g) => [g.nome, g.vezes, g.medidas.map(escrever).join(', ')])).toEqual([['PC', 2, '0,3 hectare, 5 horas'], ['Grade', 1, '3 hectares, 2,5 horas'], ['Alevinos', 1, '500 unidades'], ['Mudas de Açaí', 1, '60 unidades']]);
    expect(s.faltam).toEqual([{ oque: 'horas', n: 1 }]);
    expect(l.find((p) => p.nome === 'Mudas de Açaí')!.lotes).toEqual(['Lote 1', 'Lote 2']);
  });
  it('unidades diferentes não se misturam', () => { expect(juntar([{ valor: 5, unidade: 'kg' }, { valor: 2, unidade: 'saco' }, { valor: 1, unidade: 'kg' }])).toEqual([{ unidade: 'kg', valor: 6 }, { unidade: 'saco', valor: 2 }]); });
  it('do mais novo para o mais antigo, com a situação do pagamento', () => {
    const l = historico([S('A', 'x', { completed_at: '2026-01-10 12:00:00+00', dam_paid: true }), S('B', 'x', { status: 'pending', scheduled_date: '2026-05-01', dam_issued: true, dam_issued_at: '2020-01-01' }), S('C', 'x', { status: 'cancelled', cancelled_at: '2026-04-02T12:00:00Z', dam_paid: true, restituicao_status: 'pendente' })], [], true);
    expect(l.map((p) => [p.nome, p.dia, p.pagamento?.texto])).toEqual([['B', '2026-05-01', 'DAM em atraso'], ['C', '2026-04-02', 'Devolução da DAM pendente'], ['A', '2026-01-10', 'DAM paga']]);
    const semValores = historico([S('C', 'x', { status: 'cancelled', dam_paid: true, restituicao_status: 'pendente' })], [], false);
    expect(semValores[0].pagamento?.texto).toBe('DAM paga');
  });
  it('dia no horário daqui', () => { const d = new Date(2026, 0, 31, 23, 30); expect(diaLocal(d.toISOString())).toBe('2026-01-31'); expect(diaLocal('2026-02-01')).toBe('2026-02-01'); expect(diaLocal(null)).toBe(''); });
});

describe('cadastro', () => {
  const banco = { id: 'p', name: 'ANA  LIMA', cpf: '000.000.001-00', phone: '(66) 99999-9999', settlement_id: 'l', gleba_id: 'g', location_name: null, locations: { name: 'Sede' }, latitude: -10.5, longitude: -51.5, caf: 'MT123', distribui: ['feiras'], distribui_outro: null };
  const f = () => { const a = paraFormulario(banco); return { ...a, latitude: '-10.5', longitude: '-51.5' }; };
  it('sem mudança, nada vai para o banco; o CAF não se perde', () => { expect(paraBanco(f(), paraFormulario(banco))).toEqual({}); });
  it('vai só o que mudou', () => {
    expect(paraBanco({ ...f(), phone: '(66) 98888-8888', distribui: ['outro', 'mercados'], distribuiOutro: ' Laticínio ' }, paraFormulario(banco))).toEqual({ phone: '(66) 98888-8888', distribui: ['mercados', 'outro'], distribui_outro: 'Laticínio' });
    expect(paraBanco({ ...f(), distribui: [], latitude: '', longitude: '' }, paraFormulario(banco))).toEqual({ distribui: null, latitude: null, longitude: null });
    expect(paraBanco({ ...f(), cpf: '000.000.002-00' }, paraFormulario(banco))).toEqual({ cpf: '000.000.002-00' });
  });
  it('desmarcar "outro" apaga o complemento junto', () => { const b = { ...banco, distribui: ['outro'], distribui_outro: 'Laticínio' }; expect(paraBanco({ ...f(), distribui: ['feiras'], distribuiOutro: 'Laticínio' }, paraFormulario(b))).toEqual({ distribui: ['feiras'], distribui_outro: null }); });
  it('conta como a pagar o que tem comunicado ou DAM e não foi pago', () => {
    const s = (x: object) => damAPagar({ status: 'completed', ...x });
    expect([s({ comunicado_emitido: true }), s({ dam_issued: true }), s({ dam_issued: true, dam_paid: true }), s({ dam_issued: true, posto_sem_data: true }), s({ dam_issued: true, dam_revisao_em: 'x' }), s({ dam_issued: true, status: 'cancelled' }), s({})]).toEqual([true, true, false, false, false, false, false]);
  });
  it('mostra o nome escrito no lugar de "Outro"', () => { expect(destinos(['outro', 'pnae'], 'Laticínio')).toEqual(['PNAE', 'Laticínio']); expect(destinos(null)).toEqual([]); });
});

describe('abertos por último', () => {
  beforeEach(() => localStorage.clear());
  const id = (k: number) => `00000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
  it('guarda até seis, sem repetir, e aceita memória estragada', () => {
    [1, 2, 3, 4, 5, 6, 7, 3].forEach((k) => guardarAberto(id(k)));
    expect(lerAbertos()).toEqual([3, 7, 6, 5, 4, 2].map(id));
    expect(guardarAberto(id(3), true)).toEqual([7, 6, 5, 4, 2].map(id));
    localStorage.setItem('siscampo:produtores:abertos', '{x');
    expect(lerAbertos()).toEqual([]);
  });
});
