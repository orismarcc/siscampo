/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import * as X from 'xlsx';
import { COLUMN_DEFS } from '@/utils/importTemplate';

// Pessoas, serviços e CPFs inventados (os CPFs são impossíveis de propósito).
const b = vi.hoisted(() => ({ gravou: [] as any[], avisos: [] as any[], conferiu: 0, caiConferir: false, caiGravar: false, repetidas: [] as number[], cadastro: {} as Record<string, any>, listasCaem: false }));
vi.mock('@/lib/documents', async (o) => ({ ...(await o<any>()), isValidDocument: (v: string) => /^0{6}\d{5}$/.test(v.replace(/\D/g, '')) }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('./ImportarAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/hooks/use-toast', () => { const toast = (x: any) => { b.avisos.push(x); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/integrations/supabase/client', () => {
  const T: Record<string, any[]> = { demand_types: [{ id: 'grade', name: 'Grade', is_active: true }], settlements: [{ id: 'bv', name: 'Boa Vista' }], machinery: [], user_roles: [], responsible_technicians: [] };
  const dar = (f: () => any) => { const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve().then(() => { try { return { data: f(), error: null }; } catch (error) { return { data: null, error }; } }).then(ok, no) : () => c) }); return c; };
  return { supabase: { from: (t: string) => dar(() => { if (b.listasCaem) throw { message: 'Failed to fetch' }; return T[t]; }),
    rpc: (f: string, p: any) => dar(() => {
      if (f === 'importar_conferir') { b.conferiu++; if (b.caiConferir) throw { message: 'Failed to fetch' }; return p._linhas.map((l: any) => ({ n: l.n, id: null, nome: null, por: null, ja: 0, ...b.cadastro[l.nome] })); }
      b.gravou.push(p); if (b.caiGravar) throw { message: 'Failed to fetch' }; return b.repetidas.length ? { total: 0, novos: 0, repetidas: b.repetidas, ja_enviado: false } : { total: p._linhas.length, novos: p._linhas.filter((l: any) => !l.produtor).length, repetidas: [], ja_enviado: false }; }) } };
});
import ImportServicesPage from './ImportServicesPage';

const planilha = (linhas: Record<string, string>[], nome = 'teste.xlsx') => {
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([COLUMN_DEFS.map((c) => c.header), ...linhas.map((l) => COLUMN_DEFS.map((c) => l[c.header] ?? null))]), 'Atendimentos');
  const d = X.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer, f = new File([d], nome); Object.assign(f, { arrayBuffer: async () => d }); return f;
};
const L = (Produtor: string, x = {}) => ({ Produtor, 'Tipo de Serviço': 'Grade', Status: 'Pendente', 'Data Agendamento': '01/12/2026', ...x });
const abrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><ImportServicesPage /></MemoryRouter></QueryClientProvider>);
const enviar = async (f: File) => { await screen.findByRole('button', { name: 'Escolher arquivo' }); fireEvent.change(screen.getByLabelText('Arquivo da planilha'), { target: { files: [f] } }); };
const botao = (n: string | RegExp) => screen.findByRole('button', { name: n });
const pronto = async (n: number) => { const x = await botao(`Importar ${n}`); await waitFor(() => expect(x).toBeEnabled()); return x; };
beforeEach(() => { localStorage.clear(); window.scrollTo = (() => undefined) as any; window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any;
  Object.assign(b, { gravou: [], avisos: [], conferiu: 0, caiConferir: false, caiGravar: false, repetidas: [], listasCaem: false, cadastro: { 'Marta Prado': { id: 'p1', nome: 'Marta Prado', por: 'nome' }, 'Jair Reis': { id: 'p2', nome: 'Jair Reis', por: 'nome' } } }); });

describe('Importar planilha', () => {
  it('confere, corrige na tela, grava uma vez só e mostra o fim', async () => {
    abrir(); await enviar(planilha([L('Marta Prado'), L('Jair Reis', { 'Tipo de Serviço': 'Grede' }), L('Ivo Novo')]));
    await pronto(1); expect(b.gravou).toEqual([]);
    fireEvent.click(await botao('Grade')); await pronto(2);
    const cpf = screen.getByLabelText(/^CPF: Falta o CPF de Ivo Novo/); fireEvent.change(cpf, { target: { value: '123' } }); fireEvent.click(await botao('Usar este CPF')); expect(screen.getByRole('alert')).toHaveTextContent('não é válido');
    fireEvent.change(cpf, { target: { value: '00000004801' } }); fireEvent.click(await botao('Usar este CPF')); const i = await pronto(3); expect(screen.getByText(/1 produtor novo será criado/)).toBeInTheDocument();
    fireEvent.click(i); fireEvent.click(i); expect(await screen.findByText('atendimentos entraram no Siscampo')).toBeInTheDocument();
    expect(b.gravou).toHaveLength(1); expect(b.gravou[0]._linhas.map((l: any) => [l.n, l.produtor, l.cpf, l.servico])).toEqual([[2, 'p1', null, 'grade'], [3, 'p2', null, 'grade'], [4, null, '00000004801', 'grade']]);
    expect(screen.queryByText('Baixar as de fora')).toBeNull();
  });
  it('sem internet ao gravar: nada se perde e o segundo envio é o mesmo', async () => {
    b.caiGravar = true; abrir(); await enviar(planilha([L('Marta Prado')])); fireEvent.click(await pronto(1)); await waitFor(() => expect(b.avisos[0]?.title).toBe('Nada foi gravado'));
    b.caiGravar = false; fireEvent.click(await pronto(1)); await screen.findByText('atendimento entrou no Siscampo'); expect(b.gravou[1]._envio).toBe(b.gravou[0]._envio);
  });
  it('se outra pessoa cadastrou no meio, avisa e confere de novo', async () => { b.repetidas = [2]; abrir(); await enviar(planilha([L('Marta Prado')])); const antes = (await pronto(1), b.conferiu); fireEvent.click(await pronto(1)); await waitFor(() => expect(b.avisos[0]?.title).toBe('Nada foi gravado ainda')); await waitFor(() => expect(b.conferiu).toBeGreaterThan(antes)); });
  it('o que já existe fica de fora, com escolha', async () => { b.cadastro['Marta Prado'].ja = 1; abrir(); await enviar(planilha([L('Marta Prado'), L('Jair Reis')])); await pronto(1); const c = screen.getByRole('region', { name: 'Já estão no Siscampo' }); expect(within(c).getByRole('button', { name: 'Deixar de fora' })).toHaveAttribute('aria-pressed', 'true'); fireEvent.click(within(c).getByRole('button', { name: 'Entrar mesmo assim' })); fireEvent.click(await pronto(2)); await waitFor(() => expect(b.gravou[0]._linhas[0].mesmo_assim).toBe(true)); });
  it('falha ao conferir não deixa importar; tentar de novo resolve', async () => { b.caiConferir = true; abrir(); await enviar(planilha([L('Marta Prado')])); await botao('Tentar de novo'); expect(screen.queryByRole('button', { name: /^Importar/ })).toBeNull(); b.caiConferir = false; fireEvent.click(await botao('Tentar de novo')); await pronto(1); });
  it('falha depois de uma resposta mantém a tela e trava o botão', async () => { abrir(); await enviar(planilha([L('Marta Prado'), L('Jair Reis', { 'Tipo de Serviço': 'Grede' })])); await pronto(1); b.caiConferir = true; fireEvent.click(await botao('Grade')); expect(await screen.findByText('Não foi possível conferir a última resposta.')).toBeInTheDocument(); expect(await botao(/^Importar/)).toBeDisabled(); });
  it('arquivo errado explica e não sai da tela; lista do cadastro que falha também', async () => { abrir(); await enviar(new File(['x'], 'foto.png')); expect(await screen.findByRole('alert')).toHaveTextContent('arquivo do Excel'); });
  it('sem os nomes do cadastro, não deixa escolher arquivo', async () => { b.listasCaem = true; abrir(); expect(await screen.findByText('Não foi possível carregar os nomes do cadastro.')).toBeInTheDocument(); });
  it('a tela antiga continua a um toque', async () => { localStorage.setItem('siscampo:importar', 'antiga'); abrir(); fireEvent.click(await botao('Usar a tela nova')); await botao('Escolher arquivo'); expect(localStorage.getItem('siscampo:importar')).toBe('nova'); });
});
