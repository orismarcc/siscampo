import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Pessoas, registros e números inventados.
const b = vi.hoisted(() => ({ pedidos: [] as any[], caiu: false, vazio: false, pdf: [] as any[], excluido: false }));
const NOMES = { q1: 'Helena Prado', p1: 'Marlene Queiroz', t1: 'Grade', o1: 'Ivo Sales' };
const M = (id: string, x = {}) => ({ id, em: '2026-12-24T15:36:00+00:00', quem: 'q1', tabela: 'services', acao: 'UPDATE', registro: 's1', ref: 'p1', nome: null, servico: 't1', campos: ['status'], antes: { status: 'in_progress' }, depois: { status: 'completed' }, ...x });
const LINHAS = [M('m1'), M('m2', { campos: ['dam_value'], antes: { dam_value: 480 }, depois: { dam_value: 380 } }), M('m3', { quem: null, tabela: 'user_roles', registro: 'r1', ref: 'o1', servico: null, campos: ['is_active'], antes: { is_active: true }, depois: { is_active: false } }),
  ...Array.from({ length: 27 }, (_, i) => M(`c${i}`, { tabela: 'producers', acao: 'INSERT', registro: `n${i}`, ref: null, servico: null, nome: `Produtor ${i}`, campos: [], antes: {}, depois: {} }))];
const COL = ['19', '20', '21', '22', '23', '24', '25'].map((d, i) => ({ ini: `2026-12-${d}`, n: i * 2 }));
const diario = (a: any) => (b.vazio ? { total: 0, quadros: { tudo: 0, valores: 0, exclusoes: 0, acessos: 0 }, colunas: COL.map((c) => ({ ...c, n: 0 })), anterior: '2026-11-13', nomes: {}, linhas: [] }
  : { total: 34, quadros: { tudo: 1234, valores: 12, exclusoes: 3, acessos: 5 }, colunas: a._busca ? [] : COL, anterior: null, nomes: NOMES, linhas: a._antes_id ? [M('u1', { em: '2026-12-20T12:00:00+00:00', acao: 'DELETE', campos: [], antes: {}, depois: {} })] : LINHAS });
const passo = (id: string, x: any) => ({ id, em: '2026-12-20T12:00:00+00:00', quem: 'q1', tabela: 'services', acao: 'UPDATE', registro: 's1', campos: [], antes: {}, depois: {}, ...x });
const historia = () => { const l = [passo('h0', { acao: 'INSERT', depois: { status: 'pending', dam_value: null } }), passo('h1', { campos: ['dam_value'], antes: { dam_value: null }, depois: { status: 'pending', dam_value: 480 } }), passo('m1', { campos: ['status'], antes: { status: 'pending' }, depois: { status: 'completed', dam_value: 480 } })]; if (b.excluido) l.push(passo('x', { acao: 'DELETE', antes: { status: 'completed' } })); return { total: l.length, nomes: NOMES, passos: l }; };
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (n: string, a: any) => {
  b.pedidos.push([n, a]);
  const r = Promise.resolve(b.caiu ? { data: null, error: new Error('x') } : { data: n === 'auditoria_diario' ? diario(a) : historia(), error: null });
  return Object.assign(r, { abortSignal: () => r });
} } }));
vi.mock('@/lib/auditoriaPdf', () => ({ LIMITE_DO_RELATORIO: 1000, baixarPdfDaAuditoria: async (d: any, f: string[]) => { b.pdf.push([d.linhas.length, f]); } }));
vi.mock('@/pages/AuditoriaAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>tela antiga</button> }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
import AuditPage from './AuditPage';

const Onde = () => { const l = useLocation(); return <output>{l.pathname + l.search}</output>; };
const abrir = (u = '/audit') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><AuditPage /><Onde /></MemoryRouter></QueryClientProvider>);
const botao = (n: string | RegExp) => screen.getByRole('button', { name: n });
const ultimo = () => b.pedidos.filter((p) => p[0] === 'auditoria_diario').at(-1)[1];
const finalizou = () => screen.findByRole('button', { name: /Helena Prado finalizou o atendimento de Marlene Queiroz/ });

describe('Auditoria', () => {
  beforeEach(() => { localStorage.clear(); Object.assign(b, { pedidos: [], pdf: [], caiu: false, vazio: false, excluido: false }); });
  it('conta cada mudança em uma frase, com antes e depois, em uma consulta só', async () => {
    abrir();
    const l = await finalizou();
    expect(l).toHaveTextContent(/Grade/); expect(l).toHaveTextContent(/Situação:Em execução→Finalizado/);
    expect(botao(/mudou o valor da DAM de Marlene Queiroz/)).toHaveTextContent(/480,00.*380,00/);
    expect(botao(/Sistema desativou o acesso de Ivo Sales/)).toHaveTextContent(/Ativo:Sim→Não/);
    expect(b.pedidos).toHaveLength(1); expect(ultimo()).toMatchObject({ _passo: 'dia', _limite: 30, _busca: null, _ate: null });
  });
  it('recolhe as iguais em sequência e abre quando pedido', async () => {
    abrir(); await finalizou();
    expect(screen.queryByRole('button', { name: /Produtor 26/ })).toBeNull();
    fireEvent.click(botao('Mais 26 iguais'));
    expect(botao(/Produtor 26/)).toBeInTheDocument();
    fireEvent.click(botao('Recolher as iguais')); expect(screen.queryByRole('button', { name: /Produtor 26/ })).toBeNull();
  });
  it('quadros, colunas e passos filtram no banco e ficam no endereço', async () => {
    abrir(); await finalizou();
    fireEvent.click(botao(/^24 de dezembro|24 de dezembro: 10 mudanças/)); await waitFor(() => expect(ultimo()._coluna).toBe('2026-12-24'));
    fireEvent.click(botao(/^12\s*Valores e DAMs/)); await waitFor(() => expect(ultimo()).toMatchObject({ _assunto: 'valores', _coluna: null }));
    expect(screen.getByText('/audit?so=valores')).toBeInTheDocument();
    fireEvent.click(botao('Meses')); await waitFor(() => expect(ultimo()._passo).toBe('mes'));
    expect(botao('Período seguinte')).toBeDisabled();
    fireEvent.click(botao('Período anterior')); await waitFor(() => expect(ultimo()._ate).toMatch(/-01$/)); expect(botao('Período seguinte')).toBeEnabled();
  });
  it('a busca olha o histórico inteiro, some com as colunas e não vai para o endereço', async () => {
    abrir(); await finalizou();
    fireEvent.change(screen.getByLabelText('Procurar pessoa ou produtor'), { target: { value: ' marlene ' } });
    await waitFor(() => expect(ultimo()._busca).toBe('marlene'));
    expect(await screen.findByText(/com "marlene", em todo o histórico/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Quando mudou' })).toBeNull(); expect(screen.getByText('/audit')).toBeInTheDocument();
    fireEvent.click(botao('Limpar a busca')); await waitFor(() => expect(screen.getByRole('region', { name: 'Quando mudou' })).toBeInTheDocument());
  });
  it('mostra mais a partir de onde parou', async () => {
    abrir(); await finalizou();
    fireEvent.click(botao('Mostrar mais (faltam 4)'));
    expect(await screen.findByRole('button', { name: /excluiu o atendimento de Marlene Queiroz/ })).toBeInTheDocument();
    expect(ultimo()).toMatchObject({ _antes: '2026-12-24T15:36:00+00:00', _antes_id: 'c26', _limite: 100 });
    expect(screen.queryByRole('button', { name: /Mostrar mais/ })).toBeNull();
  });
  it('abre a mudança, volta passo a passo e retorna para a lista no mesmo lugar', async () => {
    abrir(); const l = await finalizou(); fireEvent.click(l);
    const j = within(await screen.findByRole('dialog', { name: 'Marlene Queiroz' }));
    expect(j.getByRole('link', { name: 'Abrir o registro' })).toHaveAttribute('href', '/services?detail=s1');
    fireEvent.click(await j.findByRole('button', { name: 'Ver a história toda (3)' }));
    expect(j.getByRole('button', { name: 'Passo 3 de 3' })).toHaveAttribute('aria-pressed', 'true'); expect(j.getByRole('button', { name: 'Avançar' })).toBeDisabled();
    fireEvent.click(j.getByRole('button', { name: 'Voltar um passo' }));
    expect(j.getByText('Valor da DAM').parentElement).toHaveAttribute('data-mudou', 'true'); expect(j.getByText('Situação').parentElement).toHaveTextContent('Esperando');
    fireEvent.click(j.getByRole('button', { name: 'Voltar para a mudança' })); fireEvent.click(j.getAllByRole('button', { name: 'Fechar' })[0]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(l).toHaveFocus();
  });
  it('não oferece abrir o que já foi excluído e avisa quando não há autor', async () => {
    b.excluido = true; abrir(); fireEvent.click(await finalizou());
    await screen.findByRole('button', { name: 'Ver a história toda (4)' }); expect(screen.queryByRole('link', { name: 'Abrir o registro' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Fechar' })[0]); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(botao(/Sistema desativou/)); expect(await screen.findByText(/não guardou o nome de quem fez/)).toBeInTheDocument();
    expect(b.pedidos.at(-1)).toEqual(['auditoria_registro', { _tabela: 'user_roles', _registro: 'o1' }]);
  });
  it('período vazio leva à mudança anterior', async () => {
    b.vazio = true; abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver a anterior, de 13 de novembro' })); await waitFor(() => expect(ultimo()._ate).toBe('2026-11-13'));
  });
  it('o relatório leva os mesmos filtros', async () => {
    abrir('/audit?so=valores&modulo=services'); await finalizou(); fireEvent.click(botao('Relatório'));
    await waitFor(() => expect(b.pdf).toEqual([[30, ['19 a 25 de dezembro', 'Valores e DAMs, Atendimentos']]])); expect(ultimo()).toMatchObject({ _assunto: 'valores', _tabela: 'services', _limite: 200 });
  });
  it('sem internet avisa e tenta de novo', async () => {
    b.caiu = true; abrir(); expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi apagado');
    b.caiu = false; fireEvent.click(botao('Tentar de novo')); await finalizou();
  });
  it('a tela antiga continua à mão', async () => {
    localStorage.setItem('siscampo:auditoria', 'antiga'); abrir(); fireEvent.click(await screen.findByText('tela antiga')); await finalizou(); expect(localStorage.getItem('siscampo:auditoria')).toBe('nova');
  });
});
