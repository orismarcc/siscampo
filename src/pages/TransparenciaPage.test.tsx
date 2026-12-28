/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { anoInicial, explicaServico, nomeDoServico, parte } from '@/lib/transparencia';

// Números e lugares inventados.
const b = vi.hoisted(() => ({ logado: false, anos: {} as Record<number, any>, cai: false, pedidos: [] as string[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: b.logado, isAssistente: false }) }));
vi.mock('./TransparenciaAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async (f: string, p: any) => { b.pedidos.push(f); return b.cai ? { data: null, error: { message: 'Failed to fetch' } } : { data: b.anos[p._ano] ?? ano(p._ano, 0), error: null }; } } }));
import TransparenciaPage from './TransparenciaPage';

const ano = (a: number, n: number) => ({ ano: a, gerado_em: '', em_aberto_hoje: 38, totais: { atendimentos: n, produtores_atendidos: n ? 7 : 0, horas_maquina: 12.5, hectares: 4, assentamentos_atendidos: 2 }, por_mes: n ? [{ mes: 1, atendimentos: n, horas: 12.5 }] : [], por_tipo: n ? [{ tipo: 'PC', atendimentos: n }] : [], por_assentamento: n ? [{ assentamento: 'Vila Zq', atendimentos: n - 2, produtores: 5, horas: 10 }, { assentamento: 'Outros (menos de 3 produtores cada)', atendimentos: 2, produtores: 2, horas: 2.5 }] : [] });
const Y = new Date().getFullYear();
const abrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/transparencia']}><TransparenciaPage /></MemoryRouter></QueryClientProvider>);
beforeEach(() => { localStorage.clear(); window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as any; Object.assign(b, { logado: false, cai: false, pedidos: [], anos: { [Y]: ano(Y, 40), [Y - 1]: ano(Y - 1, 10) } }); });

describe('Portal da Transparência', () => {
  it('abre sem login, com os números, o mês ao lado do ano anterior e os detalhes', async () => {
    abrir(); expect(await screen.findByText('atendimentos realizados')).toBeInTheDocument(); expect(new Set(b.pedidos)).toEqual(new Set(['transparencia_resumo']));
    fireEvent.click(await screen.findByRole('button', { name: /^janeiro: 40/ })); expect(screen.getByText(/horas de máquina\. Em/)).toHaveTextContent(`Em janeiro de ${Y}: 40 atendimentos e 13 horas de máquina. Em ${Y - 1}, foram 10.`);
    const pc = screen.getByRole('button', { name: 'Escavadeira (PC): 40 atendimentos' }); fireEvent.click(pc); expect(pc).toHaveAttribute('aria-expanded', 'true'); expect(within(pc.parentElement!).getByText(/É 100% do total do ano/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Outros lugares: 2 atendimentos' })).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Mais opções' })).toBeNull();
  });
  it('troca o ano e só oferece anos com números', async () => { abrir(); const g = await screen.findByRole('group', { name: 'Ano' }); await waitFor(() => expect(within(g).getAllByRole('button').map((x) => x.textContent)).toEqual([String(Y), String(Y - 1)])); fireEvent.click(within(g).getByText(String(Y - 1))); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`em ${Y - 1}`); expect(screen.getByRole('button', { name: 'Vila Zq: 8 atendimentos' })).toBeInTheDocument(); });
  it('ano novo ainda vazio: abre no anterior', async () => { b.anos[Y] = ano(Y, 0); abrir(); expect(await screen.findByRole('heading', { name: `O que a Agricultura fez em ${Y - 1}` })).toBeInTheDocument(); });
  it('sem nada em ano nenhum, diz isso', async () => { b.anos = {}; abrir(); expect(await screen.findByText(/Ainda não há atendimentos/)).toBeInTheDocument(); });
  it('se falhar, explica e deixa tentar de novo', async () => { b.cai = true; abrir(); const t = await screen.findByRole('button', { name: 'Tentar de novo' }); b.cai = false; fireEvent.click(t); expect(await screen.findByText('atendimentos realizados')).toBeInTheDocument(); });
  it('tela antiga: só a equipe vê o menu; dá para ir e voltar', async () => { b.logado = true; localStorage.setItem('siscampo:transparencia', 'antiga'); abrir(); fireEvent.click(await screen.findByText('Usar a tela nova')); expect(await screen.findByRole('button', { name: 'Mais opções' })).toBeInTheDocument(); expect(localStorage.getItem('siscampo:transparencia')).toBe('nova'); });
  it('contas pequenas e nomes', () => { expect([parte(1, 500), parte(0, 5), parte(1, 0), parte(26, 100)]).toEqual(['menos de 1%', '0%', '0%', '26%']); expect(nomeDoServico('PC')).toBe('Escavadeira (PC)'); expect(explicaServico('Assistência Técnica')).toMatch(/Visita/); expect(explicaServico('Projeto de plano de uso de bens móveis')).toBe(''); expect(anoInicial([3, 2], [{ isPending: true }, { isPending: false }])).toBeNull(); });
});
