import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

const banco = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: banco.rpc } }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('@/components/demanda/MapaDemandaCard', () => ({ MapaDemandaCard: () => null }));
vi.mock('@/components/analytics/AssociacoesNoMunicipioCard', () => ({ AssociacoesNoMunicipioCard: () => null }));
import AnalyticsPage from './AnalyticsPage';

const dados = {
  ano: 2025, anos: [2026, 2025], lugares: [{ id: 'L0', nome: 'PA Um' }, { id: 'L1', nome: 'PA Dois' }],
  tipos: [{ id: 'T0', nome: 'Grade', categoria: 'patrulha_mecanizada', op: 'grade' }, { id: 'T1', nome: 'Calcário', categoria: 'calcario', op: null }, { id: 'T2', nome: 'Mudas', categoria: 'entregas', op: null }], quem: [{ id: 'Q0', nome: 'Ana Inventada', tecnico: false }],
  servicos: [[2025, 3, 1, 0, 0, 0, 1, 2, 2.5, 30, null], [2025, 3, 2, 0, 0, 0, 1, 2, 2.5, 30, null], [2025, 4, 1, 1, 0, null, 2, 3, 1, 40, null], [2025, 4, 1, 1, 1, null, 2, null, null, 90, 25]],
  entregas: [[2025, 5, 1, 0, 1, 1, 2, 20]], cadastrados: [[2025, 3, 7]], manutencoes: [],
};
const responde = (r: unknown) => banco.rpc.mockReset().mockReturnValue({ abortSignal: () => Promise.resolve(r) });
let endereco = '';
const Onde = () => { const l = useLocation(); endereco = l.pathname + l.search; return null; };
const abrir = (busca = '?ano=2025') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[`/analytics${busca}`]}><AnalyticsPage /><Onde /></MemoryRouter></QueryClientProvider>);

describe('Análises', () => {
  beforeEach(() => { localStorage.clear(); responde({ data: dados, error: null }); });

  it('mostra os três cartões e só divide por mês ou serviço', async () => {
    abrir();
    for (const n of ['Patrulha Mecanizada', 'Entregas', 'Logística de Calcário']) expect(await screen.findByRole('button', { name: n })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Dividir' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Mês', 'Serviço']);
    expect(within(screen.getByRole('group', { name: 'Mostrar' })).getAllByRole('button')).toHaveLength(4);
  });
  it('tocar em um lugar abre os detalhes, leva à lista certa e filtra a página', async () => {
    abrir();
    fireEvent.click((await screen.findAllByRole('button', { name: /PA Dois/ }))[0]);
    const janela = await screen.findByRole('dialog');
    const link = within(janela).getByRole('link', { name: 'Ver os 2 atendimentos' }).getAttribute('href')!;
    expect(link).toContain('assentamento=L1'); expect(link).toContain('ano=2025'); expect(link).toContain('tab=archived');
    fireEvent.click(within(janela).getByRole('button', { name: 'Filtrar a página por isto' }));
    expect(endereco).toContain('lugar=L1');
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar PA Dois' }));
    expect(endereco).not.toContain('lugar');
  });
  it('o endereço guarda os filtros: ao voltar, a tela abre como estava', async () => {
    abrir('?ano=2025&lugar=L0&mostrar=h');
    expect(await screen.findByRole('button', { name: 'Tirar PA Um' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Horas' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('avisa quando os números não chegam', async () => {
    responde({ data: null, error: { message: 'x' } });
    abrir();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar'), { timeout: 5000 });
  });
});
