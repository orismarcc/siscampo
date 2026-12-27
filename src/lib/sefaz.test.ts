import { describe, expect, it } from 'vitest';
import { friendlyDbError } from './dbErrors';
import { diaValido, diasVisiveis, erroNaPessoa, escolhidoNoEnter, fimDoMes, horaDo, mesesSemFolha, partesDosTipos, type Achado } from './sefaz';

const P = (nome: string): Achado => ({ id: nome, nome, lugar: null, ultima: null, no_dia: [] }), H = '2026-11-12';
// Um CPF que só existe durante o teste.
const cpf = () => { const d = [1, 2, 3, 4, 5, 6, 7, 8, 9]; for (const k of [10, 11]) { const r = (d.reduce((s, x, i) => s + x * (k - i), 0) * 10) % 11; d.push(r === 10 ? 0 : r); } return d.join(''); };
describe('SEFAZ', () => {
  it('só aceita dia que existe e já chegou', () => { expect(['2026-11-12', '2026-11-13', '2026-02-30', '', 'x', '0026-10-01'].map((d) => diaValido(d, H))).toEqual([true, false, false, false, false, false]); });
  it('o mês termina no dia certo', () => { expect(['2026-02', '2028-02', '2026-12'].map(fimDoMes)).toEqual(['2026-02-28', '2028-02-29', '2026-12-31']); });
  it('o fim de semana só aparece quando importa', () => {
    const s = ['09', '10', '11', '12', '13', '14', '15'].map((d) => ({ dia: `2026-11-${d}`, n: d === '14' ? 2 : 0 }));
    expect(diasVisiveis(s, H, H)).toHaveLength(6); expect(diasVisiveis(s, '2026-11-15', H)).toHaveLength(7); expect(diasVisiveis(s.map((x) => ({ ...x, n: 0 })), H, H)).toHaveLength(5);
  });
  it('a hora só vale para quem foi registrado no próprio dia', () => { const criado = new Date(2026, 10, 12, 9, 5).toISOString(); expect(horaDo({ dia: H, criado })).toBe('09:05'); expect(horaDo({ dia: '2026-11-10', criado })).toBe(''); });
  it('a folha só falta em mês fechado que teve atendimento', () => { const m = (mes: number, n: number, folhas = 0) => ({ mes, n, folhas, antes: 0 }); expect(mesesSemFolha(2026, [m(8, 0), m(9, 4), m(10, 4, 1), m(11, 4)], H).map((x) => x.mes)).toEqual([9]); });
  it('a cor é do serviço, mesmo quando falta algum', () => { expect(partesDosTipos({ Outros: 1, 'Nota Fiscal': 3 }).map((p) => p.cor)).toEqual([0, 3]); });
  it('Enter não escolhe entre duas pessoas de mesmo nome', () => { expect(escolhidoNoEnter([P('José Teste'), P('JOSE TESTE')])).toBeNull(); expect(escolhidoNoEnter([P('Ana'), P('Bia')])?.id).toBe('Ana'); expect(escolhidoNoEnter([])).toBeNull(); });
  it('documento novo precisa estar certo; o antigo, não mexido, passa', () => {
    const p = { name: 'Ana', cpf: '48', phone: null, settlement_id: null, location: null };
    expect(erroNaPessoa(p)).toMatch(/Confira o CPF/); expect(erroNaPessoa(p, p)).toBeNull(); expect(erroNaPessoa({ ...p, cpf: '' })).toMatch(/Informe o CPF/); expect(erroNaPessoa({ ...p, cpf: cpf() })).toBeNull(); expect(erroNaPessoa({ ...p, name: ' ' }, p)).toBe('Informe o nome.');
  });
  it('a recusa do banco sai em português', () => { expect(friendlyDbError({ message: 'SEFAZ: este dia ainda não chegou.' })).toBe('Este dia ainda não chegou.'); expect(friendlyDbError({ code: '23503', message: 'update or delete on table "sefaz_producers" violates foreign key constraint "x"' })).toBe('Esta pessoa tem atendimentos e não pode ser excluída.'); });
});
