import { describe, expect, it } from 'vitest';
import { agrupar, camposVisiveis, enderecoDoRegistro, frase, lerValorDoCampo, nomeDaColuna, outroPeriodo, periodo, refazer, textoDaFrase, troca, type Historia, type Mudanca } from './auditoria';
import { pdfDaAuditoria } from './auditoriaPdf';

const N = { q: 'Helena Prado', o: 'Ivo Sales', '41000000-0000-0000-0000-0000000000a1': 'PA Lagoa Azul' }, HOJE = new Date(2026, 11, 25, 15);
const m = (x: Partial<Mudanca>): Mudanca => ({ id: '1', em: '2026-12-24T15:00:00Z', quem: 'q', tabela: 'services', acao: 'UPDATE', registro: 's', ref: 'p', nome: null, servico: null, campos: Object.keys(x.depois ?? {}), antes: {}, depois: {}, ...x });
const diz = (x: Partial<Mudanca>) => textoDaFrase(frase(m(x), 'Adão', N));

describe('frases da auditoria', () => {
  it.each([
    [{ acao: 'INSERT' }, 'Helena Prado cadastrou o atendimento de Adão'], [{ acao: 'INSERT', tabela: 'producers' }, 'Helena Prado cadastrou Adão'], [{ acao: 'DELETE', tabela: 'deliveries' }, 'Helena Prado excluiu a entrega de Adão'],
    [{ depois: { status: 'cancelled' } }, 'Helena Prado cancelou o atendimento de Adão'], [{ antes: { status: 'cancelled' }, depois: { status: 'pending' } }, 'Helena Prado reabriu o atendimento de Adão'],
    [{ depois: { dam_paid: true, dam_paid_at: 'x' } }, 'Helena Prado marcou como paga a DAM de Adão'], [{ depois: { dam_paid: false } }, 'Helena Prado desmarcou o pagamento da DAM de Adão'],
    [{ depois: { posto_valor: 90, posto_pago_em: 'x' } }, 'Helena Prado registrou o pagamento no posto de Adão'], [{ antes: { operator_id: null }, depois: { operator_id: 'o' } }, 'Helena Prado escolheu o operador de Adão'],
    [{ tabela: 'auth.users', acao: 'PASSWORD_RESET' }, 'Helena Prado deu uma senha provisória para Adão'], [{ tabela: 'profiles', depois: { job_title: 'x' } }, 'Helena Prado mudou o cargo de Adão'],
    [{ tabela: 'producers', depois: { settlement_id: 'x', location_name: null } }, 'Helena Prado mudou o lugar de Adão'], [{ quem: null, tabela: 'user_roles', depois: { is_active: true } }, 'Sistema ativou o acesso de Adão'],
    [{ quem: 'sumiu', tabela: 'tabela_nova', depois: { x: 1 } }, 'Usuário excluído mudou tabela nova Adão'],
  ] as [Partial<Mudanca>, string][])('%#', (x, texto) => expect(diz(x)).toBe(texto));
  it('lê cada valor como a pessoa lê', () => {
    const v = (c: string, x: unknown) => lerValorDoCampo(c, x, N).replace(/\s/g, ' ');
    expect([v('dam_value', 320), v('dam_paid', false), v('status', 'proximo'), v('scheduled_date', '2026-12-05'), v('settlement_id', '41000000-0000-0000-0000-0000000000a1'), v('operator_id', '41000000-0000-0000-0000-0000000000ff'), v('notes', ''), v('worked_hours', 2.5), v('ano', 2026), v('dam_receipt_url', '•'), v('cpf_encrypted', '•'), v('priority', 'high'), v('demand_type_ids', [])])
      .toEqual(['R$ 320,00', 'Não', 'Próximo', '05/12/2026', 'PA Lagoa Azul', 'Não está mais no sistema', 'Vazio', '2,5', '2026', 'Anexado', 'Preenchido', 'Alta', 'Vazio']);
    expect(troca('dam_receipt_url', '•', '•', N)).toEqual({ antes: 'Anexado', depois: 'Trocado' });
  });
  it('esconde só o controle interno, e nunca tudo', () => { expect(camposVisiveis(['status', 'updated_at', 'position'])).toEqual(['status']); expect(camposVisiveis(['position'])).toEqual(['position']); });
  it('recolhe a partir de quatro iguais', () => {
    const l = (n: number) => agrupar(Array.from({ length: n }, (_, i) => m({ id: String(i), acao: 'INSERT' })), N).map((g) => g.resto.length);
    expect(l(3)).toEqual([0, 0, 0]); expect(l(4)).toEqual([3]);
  });
  it('a história mostra como era antes do primeiro passo guardado e junta a senha', () => {
    const p = (id: string, x: object) => ({ id, em: '2026-12-20T12:00:00Z', quem: 'q', tabela: 'producers', acao: 'UPDATE', registro: 'p', campos: [] as string[], antes: {}, depois: {}, ...x });
    const h: Historia = { total: 2, nomes: N, passos: [p('a', { campos: ['phone'], antes: { name: 'Adão', phone: '1' }, depois: { name: 'Adão', phone: '2' } }), p('b', { acao: 'DELETE', antes: { name: 'Adão', phone: '2' } })] };
    const q = refazer(h);
    expect(q).toHaveLength(3); expect(q[0].passo).toBeNull(); expect(q[0].ficha).toEqual([{ campo: 'name', valor: 'Adão', antes: null }, { campo: 'phone', valor: '1', antes: null }]);
    expect(q[1].ficha[1]).toEqual({ campo: 'phone', valor: '2', antes: '1' }); expect(q[2].ficha.map((x) => x.valor)).toEqual(['Adão', '2']);
    const s = refazer({ total: 2, nomes: N, passos: [p('a', { tabela: 'auth.users', acao: 'PASSWORD_RESET', depois: { senha_redefinida: true } }), p('b', { tabela: 'profiles', campos: ['name'], antes: { name: 'A' }, depois: { name: 'B' } })] });
    expect(s.map((x) => x.ficha.map((y) => `${y.campo}=${y.valor}`).join())).toEqual(['name=A', 'name=A,senha_redefinida=Provisória', 'name=B']);
  });
  it('nomes das colunas e do período', () => {
    expect([nomeDaColuna('2026-12-25', 'dia', HOJE), nomeDaColuna('2026-12-24', 'dia', HOJE), nomeDaColuna('2026-12-21', 'semana', HOJE), nomeDaColuna('2026-12-01', 'mes', HOJE)]).toEqual(['hoje', 'qui 24', '21/12', 'dez']);
    expect([periodo('2026-12-19', '2026-12-25', 'dia', HOJE), periodo('2026-11-28', '2026-12-04', 'dia', HOJE), periodo('2026-11-09', '2026-12-21', 'semana', HOJE), periodo('2026-06-01', '2026-12-01', 'mes', HOJE), periodo('2025-12-29', '2026-01-04', 'dia', HOJE)])
      .toEqual(['19 a 25 de dezembro', '28 de novembro a 4 de dezembro', '9 de novembro a 27 de dezembro', 'junho a dezembro de 2026', '29 de dezembro de 2025 a 4 de janeiro de 2026']);
    expect([outroPeriodo(null, 'dia', -1, HOJE), outroPeriodo('2026-12-18', 'dia', 1, HOJE), outroPeriodo(null, 'mes', -1, new Date(2026, 11, 31)), outroPeriodo('2026-05-01', 'mes', 1, HOJE), outroPeriodo('2026-11-02', 'semana', 1, HOJE), outroPeriodo('2026-10-30', 'semana', 1, HOJE)]).toEqual(['2026-12-18', null, '2026-05-01', null, null, '2026-12-18']);
  });
  it('só abre o que tem tela própria', () => { expect(enderecoDoRegistro(m({}))).toBe('/services?detail=s'); expect(enderecoDoRegistro(m({ tabela: 'service_photos', ref: 's9' }))).toBe('/services?detail=s9'); expect(enderecoDoRegistro(m({ tabela: 'producers' }))).toBeNull(); });
  it('o relatório sai com a lista e diz quando foi cortado', () => {
    const doc = pdfDaAuditoria({ total: 5000, quadros: {} as never, colunas: [], anterior: null, nomes: N, linhas: [m({ nome: 'Adão', antes: { dam_value: 1 }, depois: { dam_value: 2 } })] }, ['19 a 25 de dezembro'], undefined, HOJE), t = doc.output();
    expect(t).toContain('As 1 mais novas de 5.000'); expect(t).toContain('Valor da DAM');
  });
});
