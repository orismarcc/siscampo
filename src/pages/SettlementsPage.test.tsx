import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Lugares, pessoas e números inventados.
const b = vi.hoisted(() => ({ mudou: [] as unknown[], rpc: [] as unknown[], caiu: false, pleno: true, pdf: [] as unknown[], vazio: false }));
const m = (f = (_: unknown) => {}) => ({ isPending: false, mutate: f, mutateAsync: async (v: unknown) => { f(v); return {}; } });
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ canDelete: b.pleno }) }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/hooks/useSupabaseData', () => ({
  SERVICE_COLUMNS: '*', useGlebas: () => ({ data: [{ id: 'g1', name: 'GLEBA IPÊ', settlement_id: 'a' }], isLoading: false }),
  useCreateGleba: () => m(), useUpdateGleba: () => m(), useDeleteGleba: () => m((v) => b.mudou.push(['gleba', v])),
  useCreateSettlement: () => m((v) => b.mudou.push(['criar', v])), useUpdateSettlement: () => m((v) => b.mudou.push(['mudar', v])), useDeleteSettlement: () => m((v) => b.mudou.push(['excluir', v])),
}));
const L = (id: string, nome: string, x = {}) => ({ id, nome, criado: null, produtores: 0, atendidos: 0, so_entrega: 0, feitos: 0, patrulha: 0, execucao: 0, esperando: 0, desde: null, ultimo: null, entregas: 0, tipos: [], glebas: [], operadores: ['Zeca'], em_uso: true, ...x });
const LUGARES = [
  L('a', 'PA Lagoa Azul', { produtores: 10, atendidos: 8, esperando: 3, desde: '2026-06-01', feitos: 9, tipos: [{ nome: 'Grade', feitos: 9, esperando: 3 }], glebas: ['GLEBA IPÊ'], so_entrega: 1, entregas: 4 }),
  L('b', 'PA Boa Vista', { produtores: 40, atendidos: 5, esperando: 2, desde: '2026-04-01' }),
  L('c', 'PA Água Limpa', { operadores: [], em_uso: false }),
];
const gente = (de: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${de + i}`, nome: `Produtor ${de + i}`, telefone: i ? null : '66999990000', gleba: null, pedido: de + i === 0 ? '2026-04-01' : null, execucao: false, entrega: i === 1 }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (n: string, a?: any) => {
  b.rpc.push(a ? [n, a._limite, a._pular] : n);
  const r = Promise.resolve(b.caiu ? { data: null, error: new Error('x') } : { data: n === 'assentamentos_resumo' ? (b.vazio ? [] : LUGARES) : { total: 35, pediram: 1, lista: a._limite === null ? gente(0, 35) : a._pular ? gente(30, 5) : gente(0, 30) }, error: null });
  return Object.assign(r, { abortSignal: () => r });
}, from: () => { const c: any = { range: () => Promise.resolve({ data: [{ id: 's1' }], error: null }) }; for (const n of ['select', 'eq', 'in', 'order']) c[n] = () => c; return c; } } }));
vi.mock('@/lib/lugarPdf', () => ({ baixarPdfDoLugar: async (l: any, f: unknown[], p: unknown[]) => { b.pdf.push([l.nome, f.length, p.length]); } }));
vi.mock('@/pages/AssentamentosAntigo', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>tela antiga</button> }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
import SettlementsPage from './SettlementsPage';

const Onde = () => { const l = useLocation(); return <output>{l.pathname + l.search}</output>; };
const abrir = (u = '/settlements') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><SettlementsPage /><Onde /></MemoryRouter></QueryClientProvider>);
const nomes = async () => within(await screen.findByRole('list', { name: 'Assentamentos' })).getAllByRole('button').map((x) => x.querySelector('strong')!.textContent);
const botao = (n: string | RegExp) => screen.getByRole('button', { name: n });

describe('Assentamentos', () => {
  beforeEach(() => { localStorage.clear(); Object.assign(b, { mudou: [], rpc: [], pdf: [], caiu: false, pleno: true, vazio: false }); });
  it('abre pela aba Nome, que é a primeira, com uma consulta só', async () => {
    abrir();
    expect(await nomes()).toEqual(['PA Água Limpa', 'PA Boa Vista', 'PA Lagoa Azul']);
    const abas = within(screen.getByRole('group', { name: 'Ordem' })).getAllByRole('button');
    expect(abas.map((x) => x.textContent)).toEqual(['Nome', 'Falta atender', 'Espera maior']);
    expect(abas[0]).toHaveAttribute('aria-pressed', 'true');
    expect(b.rpc).toEqual(['assentamentos_resumo']);
  });
  it('muda a ordem por quem falta e por espera', async () => {
    abrir(); await nomes();
    fireEvent.click(botao('Falta atender')); expect(await nomes()).toEqual(['PA Boa Vista', 'PA Lagoa Azul', 'PA Água Limpa']);
    fireEvent.click(botao('Espera maior')); expect((await nomes())[0]).toBe('PA Boa Vista');
    expect(screen.getByText(/ordem=espera/)).toBeInTheDocument();
  });
  it('os quadros somam e filtram; a busca ignora acento', async () => {
    abrir(); await nomes();
    fireEvent.click(botao(/^5\s*Pedidos esperando/)); expect(await nomes()).toEqual(['PA Boa Vista', 'PA Lagoa Azul']);
    fireEvent.click(botao(/^1\s*Sem operador/)); expect(await nomes()).toEqual(['PA Água Limpa']);
    fireEvent.click(botao(/^1\s*Menos da metade/)); expect(await nomes()).toEqual(['PA Boa Vista']);
    fireEvent.click(botao(/^3\s*Lugares/));
    fireEvent.change(screen.getByLabelText('Procurar o lugar'), { target: { value: 'agua' } }); expect(await nomes()).toEqual(['PA Água Limpa']);
  });
  it('a ficha leva aos atendimentos e aos produtores daquele lugar', async () => {
    abrir('/settlements?lugar=a');
    const j = await screen.findByRole('dialog', { name: 'PA Lagoa Azul' });
    expect(j).toHaveTextContent('1 produtor só recebeu entrega, sem nenhum serviço');
    fireEvent.click(within(j).getByRole('button', { name: 'Atendimentos' }));
    expect(screen.getByText('/services?assentamento=a&grupo=todos')).toBeInTheDocument();
  });
  it('quem falta atender vem em partes', async () => {
    abrir('/settlements?lugar=b');
    fireEvent.click(await screen.findByRole('button', { name: 'Ver quem falta atender (35)' }));
    expect(await screen.findByText('Produtor 29')).toBeInTheDocument(); expect(screen.queryByText('Produtor 30')).toBeNull();
    expect(screen.getByRole('link', { name: 'Chamar Produtor 0 no WhatsApp' })).toHaveAttribute('href', 'https://wa.me/5566999990000');
    fireEvent.click(botao(/Mostrar mais \(faltam 5\)/));
    expect(await screen.findByText('Produtor 34')).toBeInTheDocument();
    expect(b.rpc).toEqual(['assentamentos_resumo', ['assentamento_faltam', 30, 0], ['assentamento_faltam', 30, 30]]);
    fireEvent.click(botao('Voltar')); expect(await screen.findByRole('button', { name: /Ver quem falta/ })).toBeInTheDocument();
  });
  it('o relatório leva a lista inteira de quem falta', async () => {
    abrir('/settlements?lugar=b');
    fireEvent.click(await screen.findByRole('button', { name: 'Relatório' }));
    await waitFor(() => expect(b.pdf).toEqual([['PA Boa Vista', 35, 1]]));
  });
  it('cadastrar não aceita nome repetido, nem com acento ou letra diferente', async () => {
    abrir(); await nomes();
    fireEvent.click(botao('Cadastrar'));
    const j = await screen.findByRole('dialog'), campo = within(j).getByLabelText('Nome');
    fireEvent.change(campo, { target: { value: ' pa agua  limpa ' } }); fireEvent.submit(campo.closest('form')!);
    expect(await within(j).findByRole('alert')).toHaveTextContent('Já existe'); expect(b.mudou).toEqual([]);
    fireEvent.change(campo, { target: { value: 'PA Novo' } }); fireEvent.submit(campo.closest('form')!);
    await waitFor(() => expect(b.mudou).toEqual([['criar', { name: 'PA Novo' }]]));
  });
  it('editar já abre com o nome certo; lugar em uso não tem botão de excluir', async () => {
    abrir('/settlements?lugar=a');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    expect(await screen.findByDisplayValue('PA Lagoa Azul')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir este lugar' })).toBeNull();
  });
  it('excluir lugar vazio só depois de confirmar, e só para quem pode', async () => {
    const t = abrir('/settlements?lugar=c');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir este lugar' }));
    const aviso = await screen.findByRole('alertdialog'); expect(b.mudou).toEqual([]);
    fireEvent.click(within(aviso).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(b.mudou).toEqual([['excluir', 'c']]));
    t.unmount(); b.pleno = false; abrir('/settlements?lugar=c');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' })); await screen.findByDisplayValue('PA Água Limpa');
    expect(screen.queryByRole('button', { name: 'Excluir este lugar' })).toBeNull();
  });
  it('excluir uma gleba agora pede confirmação', async () => {
    abrir('/settlements?lugar=a');
    fireEvent.click(await screen.findByRole('button', { name: 'Glebas' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir a gleba GLEBA IPÊ' }));
    const aviso = await screen.findByRole('alertdialog'); expect(b.mudou).toEqual([]);
    fireEvent.click(within(aviso).getByRole('button', { name: 'Excluir' })); expect(b.mudou).toEqual([['gleba', 'g1']]);
  });
  it('sem conexão avisa que nada foi apagado e tenta de novo', async () => {
    b.caiu = true; abrir();
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi apagado');
    b.caiu = false; fireEvent.click(botao('Tentar de novo')); expect(await nomes()).toHaveLength(3);
  });
  it('a tela antiga continua no menu', async () => {
    localStorage.setItem('siscampo:assentamentos', 'antigo'); abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'tela antiga' })); expect(await nomes()).toHaveLength(3);
  });
});
