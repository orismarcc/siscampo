/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { avisosDe, faixaDe, horasPorMes, paraLigar, siteOficial, calcularRegularidade } from '@/lib/associacoes';

// Associações inventadas.
const b = vi.hoisted(() => ({ fez: [] as any[], t: {} as Record<string, any[]>, caiu: '', apaga: true, copiado: '' }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ canDelete: b.apaga, isFullAdmin: true }) }));
vi.mock('@/hooks/use-toast', () => { const toast = () => undefined; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('./AssociacoesAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/integrations/supabase/client', () => {
  const from = (t: string) => { const f: any[] = []; let op = '', dado: any, um = false; const ler = () => { if (b.caiu === t) throw { message: 'caiu' }; let l = (b.t[t] ?? []).filter((x) => f.every(([k, v]) => x[k] === v)); if (op) { b.fez.push([op, t, dado]); if (op === 'update') l = l.map((x) => Object.assign(x, dado)); if (op === 'insert' || op === 'upsert') { l = [{ id: 'novo', ...dado }]; b.t[t] = [...(b.t[t] ?? []), ...l]; } } return um ? l[0] : structuredClone(l); };
    const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve().then(() => { try { return { data: ler(), error: null }; } catch (error) { return { data: null, error }; } }).then(ok, no) : (...a: any[]) => { if (k === 'eq') f.push(a); if (k === 'single') um = true; if (['insert', 'update', 'upsert', 'delete'].includes(String(k))) { op = String(k); dado = a[0]; } return c; }) }); return c; };
  return { supabase: { from, storage: { from: () => ({}) } } };
});
import AssociacoesPage from './AssociacoesPage';
import AssociacaoPage from './AssociacaoPage';

const dia = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const A = (id: string, nome: string, x = {}) => ({ id, nome, sigla: null, cnpj: null, situacao: 'ativa', tipo: 'rural', settlement_id: null, presidente_nome: null, presidente_telefone: null, telefone: null, email: null, mandato_fim: null, numero_associados: null, ...x }) as any;
const I = (id: string, nome: string, x = {}) => ({ id, codigo: id, nome, categoria: 'fiscal', descricao: null, como_obter: 'Peça no balcão', link_oficial: null, obrigatorio: true, tem_validade: true, ordem: 1, ativo: true, ...x }) as any;
const D = (id: string, a: string, item: string | null, val: string | null) => ({ id, associacao_id: a, item_id: item, titulo: 'Papel', data_emissao: null, data_validade: val, arquivo_path: 'x', created_at: dia(-9) }) as any;
const Onde = () => { const l = useLocation(); return <output data-testid="onde">{l.pathname + l.search}</output>; }, onde = () => screen.getByTestId('onde').textContent;
const abrir = (u = '/associacoes') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><Routes><Route path="/associacoes" element={<AssociacoesPage />} /><Route path="/associacoes/:id" element={<AssociacaoPage />} /></Routes><Onde /></MemoryRouter></QueryClientProvider>);
const clicar = async (n: string | RegExp) => { fireEvent.click(await screen.findByRole('button', { name: n })); };
beforeEach(() => {
  localStorage.clear(); Object.assign(navigator, { clipboard: { writeText: async (x: string) => { b.copiado = x; } } });
  Object.assign(b, { fez: [], caiu: '', apaga: true, copiado: '', t: {
    associacoes: [A('a1', 'Associação Modelo', { cnpj: '11222333000181', presidente_nome: 'Rute Exemplo', presidente_telefone: '(66) 99999-9999' }), A('a2', 'Associação Vazia'), A('a3', 'Associação Parada', { situacao: 'inativa' })],
    associacao_checklist_itens: [I('i1', 'Certidão Um', { link_oficial: 'https://exemplo.test/um' }), I('i2', 'Certidão Dois', { ordem: 2, link_oficial: 'javascript:alert(1)' })],
    associacao_documentos: [D('d1', 'a1', 'i1', dia(200)), D('d2', 'a1', 'i2', dia(200))], associacao_dispensas: [], associacao_cessoes: [], associacao_atendimentos: [] } });
});

describe('Associações: contas', () => {
  it('separa em faixas e não conta a inativa nos avisos', () => {
    const { associacoes: as, associacao_checklist_itens: it, associacao_documentos: ds } = b.t;
    expect(faixaDe(calcularRegularidade('a1', it, ds, []))).toBe('dia'); expect(faixaDe(calcularRegularidade('a2', it, ds, []))).toBe('muito');
    const l = avisosDe([...as, A('a4', 'Mandato', { mandato_fim: dia(3) }), A('a5', 'Fora', { situacao: 'inativa', mandato_fim: dia(-3) })], it, [D('d9', 'a2', 'i1', dia(-2))], []);
    expect(l.map((x) => [x.associacao.id, x.dias, x.doc])).toEqual([['a2', -2, 'i1'], ['a4', 3, null]]);
  });
  it('atalho só com endereço seguro e número só com algarismos', () => {
    expect(siteOficial('javascript:alert(1)')).toBeNull(); expect(siteOficial('http://x.test')).toBeNull(); expect(siteOficial(' https://x.test/a ')).toBe('https://x.test/a');
    expect(paraLigar('(66) 99999-9999')).toBe('tel:+5566999999999'); expect(paraLigar('sem')).toBeNull();
  });
  it('horas de cada mês com o ano anterior', () => {
    const h = horasPorMes([{ data_atendimento: '2026-02-01', horas: 1.5 }, { data_atendimento: '2026-02-28', horas: 2 }, { data_atendimento: '2025-02-10', horas: 4 }] as any, 2026);
    expect(h[1]).toEqual({ mes: 2, n: 3.5, antes: 4 }); expect(h[0].n).toBe(0);
  });
});

describe('Associações: telas', () => {
  it('mostra quantas estão em dia e filtra', async () => {
    abrir(); expect(await screen.findByText('de 2 associações')).toBeInTheDocument(); expect(screen.getByText('Associação Parada')).toBeInTheDocument();
    await clicar(/^Tudo em dia/); expect(screen.queryByText('Associação Vazia')).toBeNull(); expect(onde()).toBe('/associacoes?so=dia');
  });
  it('o que falta no cartão abre direto o documento', async () => {
    abrir(); await clicar(/^Falta Certidão Um, Associação Vazia/); expect(onde()).toBe('/associacoes/a2?doc=i1'); expect(await screen.findByText('Peça no balcão')).toBeInTheDocument();
  });
  it('se uma parte não carrega, não mostra porcentagem errada', async () => {
    b.caiu = 'associacao_documentos'; abrir(); expect(await screen.findByText(/Não foi possível carregar as associações/)).toBeInTheDocument(); expect(screen.queryByText('Associação Modelo')).toBeNull();
  });
  it('o site oficial abre sem o CNPJ no endereço e deixa o CNPJ copiado', async () => {
    abrir('/associacoes/a1?doc=i1'); const site = await screen.findByRole('link', { name: /Abrir o site oficial/ }); expect(site).toHaveAttribute('href', 'https://exemplo.test/um'); fireEvent.click(site); expect(b.copiado).toBe('11.222.333/0001-81');
  });
  it('mostra o telefone para ligar', async () => { abrir('/associacoes/a1'); expect(await screen.findByRole('link', { name: 'Ligar para Rute Exemplo' })).toHaveAttribute('href', 'tel:+5566999999999'); });
  it('"não se aplica" pede motivo e toque duplo grava uma vez', async () => {
    abrir('/associacoes/a2?doc=i1'); await clicar('Não se aplica a esta associação'); expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Por que não se aplica?'), { target: { value: 'sem empregados' } }); const c = screen.getByRole('button', { name: 'Confirmar' }); fireEvent.click(c); fireEvent.click(c);
    await waitFor(() => expect(b.fez).toEqual([['upsert', 'associacao_dispensas', { associacao_id: 'a2', item_id: 'i1', motivo: 'sem empregados' }]]));
  });
  it('quem não pode excluir não vê o botão', async () => { b.apaga = false; abrir('/associacoes/a1?doc=i1'); await screen.findByText('Peça no balcão'); expect(screen.queryByRole('button', { name: /^Excluir/ })).toBeNull(); });
  it('editar grava só o que mudou', async () => {
    abrir('/associacoes/a1?aba=dados'); await clicar('Editar dados'); fireEvent.change(await screen.findByLabelText(/^Sigla/), { target: { value: 'AM' } }); await clicar(/^Salvar/);
    await waitFor(() => expect(b.fez).toEqual([['update', 'associacoes', { sigla: 'AM' }]]));
  });
  it('associação que não existe e tela antiga', async () => {
    const t = abrir('/associacoes/zz'); expect(await screen.findByText('Esta associação não existe mais.')).toBeInTheDocument(); t.unmount();
    localStorage.setItem('siscampo:associacoes', 'antiga'); abrir(); await clicar('Usar a tela nova'); expect(await screen.findByText('Com toda a documentação em dia')).toBeInTheDocument(); expect(localStorage.getItem('siscampo:associacoes')).toBe('nova');
  });
});
