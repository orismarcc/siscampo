/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Pessoas inventadas.
const b = vi.hoisted(() => ({ fez: [] as any[], avisos: [] as any[], recusa: '', caiu: false, ja: 0, total: 2, s: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ canDelete: true }) }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push(t); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('./SefazAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/integrations/supabase/client', () => {
  const P = [{ id: 'p1', nome: 'RUTE EXEMPLO' }, { id: 'p2', nome: 'NILO MODELO' }], tipos = (l: any[]) => l.reduce((o, x) => ({ ...o, [x.tipo]: (o[x.tipo] ?? 0) + 1 }), {});
  const rpcs: any = {
    sefaz_achar: (a: any) => { const l = P.filter((p) => p.nome.toLowerCase().includes(a._busca.toLowerCase())); return { total: l.length, pessoas: l.map((p) => ({ ...p, lugar: null, ultima: null, no_dia: [] })) }; },
    sefaz_lista: (a: any) => { if (b.caiu) throw { message: 'caiu' }; const l = b.s.filter((x) => x.dia >= a._de && x.dia <= a._ate); return { total: l.length, pessoas: 1, achados: l.length, tipos: tipos(l), itens: l }; },
    sefaz_semana: (a: any) => ({ dias: [{ dia: a._dia, n: b.s.length }], anterior: null }),
    sefaz_ano: () => ({ total: 1, pessoas: 1, tipos: {}, anos: [], meses: Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, n: 0, antes: 0, folhas: 0 })) }),
    sefaz_pessoa: (a: any) => { const p = P.find((x) => x.id === a._pessoa); return p ? { ...p, telefone: null, assentamento: 'Vila', localidade: null, documento: { tipo: 'CPF', final: '00' }, produtor: 'x9', total: b.total, tipos: {}, itens: [] } : null; },
    sefaz_registrar: (a: any) => { b.fez.push(['registrar', a]); if (b.recusa) throw { message: b.recusa }; if (b.ja && !a._mesmo_assim) return { ids: [], ja: b.ja }; const ids = Array.from({ length: a._quantas }, (_, i) => `${a._registro}${i}`); b.s = [...b.s, ...ids.map((id) => ({ id, pessoa: a._pessoa, nome: P.find((p) => p.id === a._pessoa)!.nome, lugar: null, tipo: a._tipo, dia: a._dia, nota: null, criado: null }))]; return { ids, ja: b.ja }; },
  };
  const promessa = (ler: () => any) => { const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve().then(() => { try { return { data: ler(), error: null }; } catch (error) { return { data: null, error }; } }).then(ok, no) : () => c) }); return c; };
  const from = (t: string) => { let que = '', dado: any, ids: any; const ler = () => { if (t === 'sefaz_producers' && !que) return { name: 'RUTE EXEMPLO', cpf: '48', phone: null, settlement_id: null, location: 'Km 3' }; if (t !== 'sefaz_services') return t === 'sefaz_producers' ? (b.fez.push([que, t, dado ?? ids]), { id: 'p1' }) : []; b.fez.push([que, dado ?? ids]); if (que === 'delete') { const l = b.s.filter((x) => [ids].flat().includes(x.id)); b.s = b.s.filter((x) => !l.includes(x)); return l; } if (que === 'insert') { b.s = [...b.s, ...dado]; return null; } return { updated_at: 'v2' }; };
    const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => promessa(ler).then(ok, no) : (...a: any[]) => { if (['insert', 'update', 'delete'].includes(String(k))) { que = String(k); dado = a[0]; } if (k === 'in' || (k === 'eq' && a[0] === 'id')) ids = a[1]; return c; }) }); return c; };
  return { supabase: { rpc: (n: string, a: any) => promessa(() => rpcs[n](a)), from, storage: { from: () => ({}) } } };
});
import SEFAZPage from './SEFAZPage';

const Onde = () => { const l = useLocation(); return <output data-testid="onde">{l.pathname + l.search}</output>; }, onde = () => screen.getByTestId('onde').textContent;
const abrir = (u = '/sefaz') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><SEFAZPage /><Onde /></MemoryRouter></QueryClientProvider>);
const botao = (n: string | RegExp) => screen.findByRole('button', { name: n }), clicar = async (n: string | RegExp) => { fireEvent.click(await botao(n)); }, RAPIDO = 'Registrar Nota Fiscal para RUTE EXEMPLO';
beforeEach(() => { localStorage.clear(); Object.assign(b, { fez: [], avisos: [], recusa: '', caiu: false, ja: 0, total: 2, s: [] }); });

describe('SEFAZ', () => {
  it('um toque registra uma vez, mesmo com toque duplo, e dá para desfazer', async () => {
    abrir(); const t = await botao(RAPIDO); fireEvent.click(t); fireEvent.click(t);
    await waitFor(() => expect(b.avisos[0]?.title).toBe('Registrado')); expect(b.fez).toHaveLength(1); expect(b.fez[0][1]).toMatchObject({ _pessoa: 'p1', _tipo: 'Nota Fiscal', _quantas: 1, _mesmo_assim: false });
    expect(await botao(/RUTE EXEMPLO.*Abrir/)).toBeInTheDocument();
    act(() => { b.avisos[0].action.props.onClick(); b.avisos[0].action.props.onClick(); }); await waitFor(() => expect(b.avisos[1]?.title).toBe('Desfeito')); expect(b.fez.filter((x) => x[0] === 'delete')).toHaveLength(1); expect(b.s).toEqual([]);
  });
  it('repetido no dia avisa e só grava quando a pessoa confirma', async () => {
    b.ja = 1; abrir(); await clicar(RAPIDO); expect(await screen.findByText(/Já tem 1 registro de Nota Fiscal hoje/)).toBeInTheDocument(); expect(b.s).toEqual([]);
    await clicar('Mais uma'); await clicar('Guardar mais uma vez'); await waitFor(() => expect(b.s).toHaveLength(2)); expect(b.fez[1][1]).toMatchObject({ _quantas: 2, _mesmo_assim: true });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('trocar o serviço depois do aviso confere de novo', async () => {
    b.ja = 1; abrir(); await clicar(RAPIDO); await screen.findByText(/Já tem 1/); await clicar('Boleto GTA'); await clicar('Guardar'); await waitFor(() => expect(b.fez).toHaveLength(2)); expect(b.fez[1][1]).toMatchObject({ _tipo: 'Boleto GTA', _mesmo_assim: false });
  });
  it('se falhar, enviar de novo usa o mesmo número', async () => {
    b.recusa = 'Failed to fetch'; abrir(); await clicar(RAPIDO); expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi guardado. Falha de conexão');
    b.recusa = ''; await waitFor(async () => expect(await botao(RAPIDO)).toBeEnabled()); await clicar(RAPIDO); await waitFor(() => expect(b.fez).toHaveLength(2)); expect(b.fez[1][1]._registro).toBe(b.fez[0][1]._registro);
  });
  it('aberta de um dia para o outro, registra no dia novo', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 12, 17) }); try {
      abrir(); await botao(RAPIDO); vi.setSystemTime(new Date(2026, 10, 13, 8)); act(() => { document.dispatchEvent(new Event('visibilitychange')); }); await waitFor(async () => expect(await botao(RAPIDO)).toBeEnabled()); await clicar(RAPIDO);
      await waitFor(() => expect(b.fez).toHaveLength(1)); expect(b.fez[0][1]._dia).toBe('2026-11-13');
    } finally { vi.useRealTimers(); }
  });
  it('a busca não vai para o endereço', async () => { abrir(); fireEvent.change(await screen.findByLabelText('Buscar pessoa'), { target: { value: 'nilo' } }); await screen.findByText('1 pessoa encontrada'); expect(onde()).toBe('/sefaz'); });
  it('a ficha esconde o documento, leva a Produtores e só exclui quem não tem atendimento', async () => {
    const t = abrir('/sefaz?pessoa=p1'); expect(await screen.findByText('final 00')).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Excluir este cadastro' })).toBeNull(); await clicar('Abrir o cadastro'); expect(onde()).toBe('/producers?produtor=x9'); t.unmount();
    b.total = 0; abrir('/sefaz?pessoa=p1'); await clicar('Excluir este cadastro'); expect(b.fez).toEqual([]); await clicar('Excluir'); await waitFor(() => expect(b.fez).toEqual([['delete', 'sefaz_producers', 'p1']]));
  });
  it('editar grava só o campo que mudou', async () => {
    abrir('/sefaz?pessoa=p1'); await clicar('Editar dados'); fireEvent.change(await screen.findByLabelText('Localidade'), { target: { value: 'Km 9' } }); await clicar('Guardar'); await waitFor(() => expect(b.fez).toEqual([['update', 'sefaz_producers', { location: 'Km 9' }]]));
  });
  it('tirar devolve a linha inteira ao desfazer', async () => {
    abrir(); await clicar(RAPIDO); await clicar(/RUTE EXEMPLO.*Abrir/); const era = b.s[0]; await clicar('Tirar este atendimento'); await waitFor(() => expect(b.s).toEqual([]));
    await waitFor(() => expect(b.avisos.at(-1).title).toBe('Atendimento tirado')); act(() => b.avisos.at(-1).action.props.onClick()); await waitFor(() => expect(b.s).toEqual([era]));
  });
  it('passa a lista de papel com Enter, no dia da folha', async () => {
    abrir('/sefaz?mes=2020-03'); await clicar('Passar uma lista'); const campo = () => screen.getByLabelText('Próximo nome da folha'); await waitFor(() => expect(campo()).toBeDisabled());
    fireEvent.change(screen.getByLabelText('Dia da folha'), { target: { value: '2020-04-01' } }); expect(campo()).toBeDisabled(); fireEvent.change(screen.getByLabelText('Dia da folha'), { target: { value: '2020-03-10' } });
    fireEvent.change(campo(), { target: { value: 'nilo' } }); fireEvent.keyDown(campo(), { key: 'Enter' }); expect(await screen.findByText('1 nome passado')).toBeInTheDocument(); expect(b.fez[0][1]).toMatchObject({ _pessoa: 'p2', _dia: '2020-03-10' });
    fireEvent.change(campo(), { target: { value: 'zzz' } }); fireEvent.keyDown(campo(), { key: 'Enter' }); expect(await screen.findByText('Ninguém com esse nome.')).toBeInTheDocument(); expect(b.fez).toHaveLength(1);
    await clicar('Tirar NILO MODELO'); expect(await screen.findByText('Nenhum nome passado ainda')).toBeInTheDocument();
  });
  it('quando o banco não responde, diz e deixa tentar', async () => { b.caiu = true; abrir(); expect(await screen.findByText(/Não foi possível carregar os atendimentos/)).toBeInTheDocument(); b.caiu = false; await clicar('Tentar de novo'); expect(await screen.findByText('Nenhum atendimento hoje ainda.')).toBeInTheDocument(); });
  it('troca para a antiga e volta', async () => {
    localStorage.setItem('siscampo:sefaz', 'antiga'); abrir(); await clicar('Usar a tela nova'); expect(await botao('Nova pessoa')).toBeInTheDocument(); expect(localStorage.getItem('siscampo:sefaz')).toBe('nova');
  });
});
