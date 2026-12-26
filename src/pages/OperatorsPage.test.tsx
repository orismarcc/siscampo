import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ZERADO } from '@/lib/colaboradores';

// Pessoas e números inventados.
const b = vi.hoisted(() => ({ mudou: [] as unknown[], rpc: [] as string[], salvou: [] as unknown[], caiu: false, pleno: true, assistente: false, pdf: [] as unknown[] }));
const m = (f = (_: unknown) => {}) => ({ isPending: false, mutate: f, mutateAsync: async (v: unknown) => { f(v); return {}; } });
const q = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: () => {} });
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isFullAdmin: b.pleno, canDelete: b.pleno, isAssistente: b.assistente }) }));
vi.mock('@/hooks/useOperatorData', () => ({
  useAdminUsers: () => q([{ id: 'a', name: 'Marta Inventada', email: 'm@e.test', cpf: null, jobTitle: 'Supervisor' }]),
  useOperators: () => q([{ id: 'o1', name: 'Zeca Inventado', email: 'z@e.test', is_active: true }, { id: 'o2', name: 'Beto Inventado', email: 'b@e.test', is_active: false }]),
  useProfilesMap: () => q(new Map()), useToggleOperatorStatus: () => m((v) => b.mudou.push(v)),
  useCreateInternalUser: () => m(), useCreateOperator: () => m(), useDeleteOperator: () => m((v) => b.mudou.push(['excluir', v])), useUpdateOperator: () => m(), useUpdateUserProfile: () => m((v) => b.mudou.push(v)), useResetUserPassword: () => m(),
}));
vi.mock('@/hooks/useMotoristas', () => ({ useMotoristas: () => q([]), useAtivarMotorista: () => m(), useCriarMotorista: () => m() }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/hooks/useSupabaseData', () => Object.fromEntries([
  ...['useDemandTypes', 'useSettlements', 'useGlebas', 'useMachinery', 'useResponsibleTechnicians', 'useOperatorDemandTypes', 'useOperatorGlebas', 'useOperatorMachinery', 'useOperatorSettlements', 'useDriverLicense'].map((n) => [n, () => q([])]),
  ...['useCreateResponsibleTechnician', 'useDeleteResponsibleTechnician', 'useUpdateResponsibleTechnician', 'useSetDriverLicense', 'useSetOperatorDemandTypes', 'useSetOperatorGlebas', 'useSetOperatorMachinery', 'useSetOperatorSettlements'].map((n) => [n, () => m()]),
  ['SERVICE_COLUMNS', '*'], ['applyPropertyOverlay', (x: unknown) => x],
]));
const SERVICOS = [{ id: 's1', status: 'completed', completed_at: '2026-12-01', scheduled_date: '2026-11-01', created_at: '2026-11-01', producers: { name: 'Produtora Um' }, demand_types: { name: 'Grade' } }, { id: 's2', status: 'pending', scheduled_date: '2026-12-02', created_at: '2026-12-02', producers: { name: 'Produtor Dois' }, demand_types: { name: 'Trator' } }];
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: (n: string) => { b.rpc.push(n); return { abortSignal: () => Promise.resolve(b.caiu ? { data: null, error: new Error('x') } : { data: { operadores: { o1: { ...ZERADO, feitos: 1, esperando: 2 }, o2: { ...ZERADO, feitos: 5, esperando: 3 } }, tecnicos: {}, indicadores: { v1: { ...ZERADO, feitos: 1, esperando: 1 } } }, error: null }) }; },
  from: (t: string) => { const l = t === 'indicadores' ? [{ id: 'v1', nome: 'Diva Inventada', funcao: 'Vereador(a)', partido: 'Partido A', is_active: true }, { id: 'v2', nome: 'Raul Inventado', funcao: 'Vereador(a)', partido: 'Partido B', is_active: true }] : SERVICOS;
    const c: any = { range: () => Promise.resolve({ data: l, error: null }), update: (v: unknown) => ({ eq: (_: string, id: string) => ({ select: () => ({ single: async () => { b.salvou.push({ id, ...(v as object) }); return { error: null }; } }) }) }) };
    for (const n of ['select', 'order', 'eq', 'abortSignal']) c[n] = () => c; return c; },
} }));
vi.mock('@/lib/pessoaPdf', () => ({ baixarPdfDaPessoa: async (...a: unknown[]) => { b.pdf.push(a); }, baixarPdfDasIndicacoes: async (l: unknown[]) => { b.pdf.push(['todos', l.length]); } }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
import OperatorsPage from './OperatorsPage';

const abrir = (u = '/operators') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><OperatorsPage /></MemoryRouter></QueryClientProvider>);
const ficha = () => screen.findByRole('dialog');

describe('Colaboradores', () => {
  beforeEach(() => { localStorage.clear(); Object.assign(b, { mudou: [], rpc: [], salvou: [], pdf: [], caiu: false, pleno: true, assistente: false }); });
  it('quadros contam ativos, desativados e quem saiu deixando serviço', async () => {
    abrir();
    const parados = await screen.findByRole('button', { name: /1\s*Desativados com serviço/ });
    expect(screen.getByRole('button', { name: /2\s*Ativos/ })).toBeInTheDocument();
    fireEvent.click(parados);
    expect(screen.getByRole('button', { name: /Beto Inventado/ })).toHaveTextContent('3 parados');
    expect(screen.queryByRole('button', { name: /Zeca Inventado/ })).toBeNull();
    expect(b.rpc).toEqual(['colaboradores_resumo']); // uma consulta só, sem baixar os atendimentos
  });
  it('desativar avisa dos serviços em aberto e só muda depois de confirmar', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /Zeca Inventado.*2 em aberto/ }));
    fireEvent.click(within(await ficha()).getByRole('button', { name: 'Desativar' }));
    const aviso = await screen.findByRole('alertdialog');
    expect(aviso).toHaveTextContent('2 serviços em aberto continuam no nome dela');
    expect(b.mudou).toEqual([]);
    fireEvent.click(within(aviso).getByRole('button', { name: 'Desativar' }));
    expect(b.mudou).toEqual([{ userId: 'o1', is_active: false }]);
  });
  it('editar sem mexer no CPF não manda o CPF para o banco', async () => {
    abrir('/operators?pessoa=equipe:a');
    fireEvent.click(within(await ficha()).getByRole('button', { name: 'Editar' }));
    fireEvent.submit((await screen.findByDisplayValue('Marta Inventada')).closest('form')!);
    await waitFor(() => expect(b.mudou).toHaveLength(1));
    expect(b.mudou[0]).toMatchObject({ id: 'a', name: 'Marta Inventada' });
    expect(b.mudou[0]).not.toHaveProperty('cpf'); expect(b.mudou[0]).not.toHaveProperty('avatar_url');
  });
  it('cadastrar abre o formulário do grupo escolhido', async () => {
    abrir('/operators?grupo=motorista');
    fireEvent.click(await screen.findByRole('button', { name: 'Cadastrar' }));
    expect(await screen.findByRole('dialog', { name: 'Novo motorista' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar motorista' })).toBeDisabled();
  });
  it('quem não é administrador pleno não vê Nova senha nem Excluir', async () => {
    b.pleno = false; abrir('/operators?pessoa=operador:o1');
    const f = await ficha();
    expect(within(f).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(within(f).queryByRole('button', { name: 'Nova senha' })).toBeNull();
    expect(within(f).queryByRole('button', { name: 'Excluir' })).toBeNull();
  });
  it('indicações: lista os pedidos, edita e tira o relatório', async () => {
    abrir('/operators?grupo=indica');
    fireEvent.click(await screen.findByRole('button', { name: /Diva Inventada.*2.*indicações/ }));
    const f = await ficha();
    expect(await within(f).findByRole('button', { name: /Produtora Um.*Finalizado/ })).toBeInTheDocument();
    expect(within(f).queryByRole('button', { name: 'Excluir' })).toBeNull(); // já indicou: só desativa
    fireEvent.click(within(f).getByRole('button', { name: 'Editar' }));
    fireEvent.change(await screen.findByLabelText('Partido'), { target: { value: 'Partido C' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(b.salvou).toHaveLength(1));
    expect(b.salvou[0]).toMatchObject({ id: 'v1', nome: 'Diva Inventada', partido: 'Partido C', telefone: null });
  });
  it('relatório de todos sai com todos os nomes', async () => {
    abrir('/operators?grupo=indica');
    const r = await screen.findByRole('button', { name: 'Relatório' });
    await waitFor(() => expect(r).toBeEnabled());
    fireEvent.click(r);
    await waitFor(() => expect(b.pdf).toEqual([['todos', 2]]));
  });
  it('assistente de campo só consulta as indicações', async () => {
    b.pleno = false; b.assistente = true; abrir('/operators?grupo=indica&pessoa=indica:v1');
    expect(within(await ficha()).queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cadastrar', hidden: true })).toBeNull();
  });
  it('sem conexão, avisa e não mostra zero no lugar dos números', async () => {
    b.caiu = true; abrir();
    expect(await screen.findByRole('alert')).toHaveTextContent('Nenhum cadastro foi apagado');
    expect(screen.getByRole('button', { name: /Desativados com serviço/ })).toHaveTextContent('–');
    expect(screen.getByRole('button', { name: /Zeca Inventado/ })).not.toHaveTextContent('0 finalizados');
  });
});
