import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mutateAsync = vi.fn(async () => ({})), upload = vi.fn(async (): Promise<{ error: unknown }> => ({ error: null })), avisar = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({ upload, createSignedUrl: async (c: string) => ({ data: { signedUrl: `https://x/${c}` }, error: null }) }) } } }));
vi.mock('@/hooks/useSupabaseData', () => ({ useUpdateService: () => ({ mutateAsync }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: avisar }) }));
vi.mock('@/lib/jpegSemMetadados', () => ({ otimizarComprovanteDam: async (f: File) => f }));
import { itemDoAtendimento } from '@/lib/dams';
import { JanelaPagamento, type PedidoDePagamento } from './JanelaPagamento';

const s = { id: 'a1', status: 'completed', producers: { name: 'Ana Inventada' }, demand_types: { name: 'PC' }, comunicado_emitido: true, dam_value: 500 };
const fechar = vi.fn();
const abrir = (p: PedidoDePagamento) => render(<MemoryRouter><JanelaPagamento pedido={p} fechar={fechar} /></MemoryRouter>);
const anexar = () => fireEvent.change(screen.getByLabelText('Comprovante'), { target: { files: [new File(['x'], 'foto.png', { type: 'image/png' })] } });
const clicar = (nome: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); });

describe('janela de pagamento', () => {
  beforeEach(() => { vi.clearAllMocks(); upload.mockResolvedValue({ error: null }); URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {}; });

  it('por DAM: o valor do comunicado já vem e grava só colunas da DAM', async () => {
    abrir({ modo: 'novo', item: itemDoAtendimento(s) });
    fireEvent.change(screen.getByLabelText('Pago em'), { target: { value: '2026-10-05' } });
    await clicar('Salvar pagamento');
    expect(mutateAsync).toHaveBeenCalledWith({ id: 'a1', dam_issued: true, dam_paid: true, dam_paid_at: '2026-10-05', dam_value: 500 });
    expect(fechar).toHaveBeenCalled();
  });
  it('no posto: grava com o comprovante e não encosta em nenhuma coluna da DAM', async () => {
    abrir({ modo: 'novo', item: itemDoAtendimento(s) });
    await clicar('Direto no posto');
    fireEvent.change(screen.getByLabelText(/Valor pago/), { target: { value: '285.60' } });
    fireEvent.change(screen.getByLabelText('Pago em'), { target: { value: '2026-10-05' } });
    anexar();
    await clicar('Salvar pagamento');
    const gravado = (mutateAsync.mock.calls as unknown as Record<string, unknown>[][])[0][0];
    expect(gravado).toMatchObject({ id: 'a1', posto_valor: 285.6, posto_pago_em: '2026-10-05', posto_revisao_em: null });
    expect(gravado.posto_comprovante).toMatch(/^posto\/a1\//);
    expect(Object.keys(gravado).filter((k) => /^(dam|restituicao)/.test(k))).toEqual([]);
  });
  it('no posto: sem comprovante também salva, mas o valor continua obrigatório', async () => {
    abrir({ modo: 'novo', forma: 'posto', item: itemDoAtendimento(s) });
    fireEvent.change(screen.getByLabelText('Pago em'), { target: { value: '2026-10-05' } });
    await clicar('Salvar pagamento');
    expect(mutateAsync).not.toHaveBeenCalled(); expect(screen.getByText('Informe o valor pago.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Valor pago/), { target: { value: '285.60' } });
    await clicar('Salvar pagamento');
    expect(mutateAsync).toHaveBeenCalledWith({ id: 'a1', posto_valor: 285.6, posto_pago_em: '2026-10-05', posto_revisao_em: null });
    expect(upload).not.toHaveBeenCalled();
  });
  it('no posto sem o dia anotado: abre sem erro, e desfazer tira a marca', async () => {
    abrir({ modo: 'corrigir', forma: 'posto', item: itemDoAtendimento({ ...s, posto_sem_data: true }) });
    expect(screen.getByText(/não foram anotados/)).toBeTruthy(); expect(screen.queryByText('Informe a data do pagamento.')).toBeNull();
    await clicar('Desfazer pagamento'); await clicar('Desfazer pagamento');
    expect(mutateAsync).toHaveBeenCalledWith({ id: 'a1', posto_pago_em: null, posto_valor: null, posto_comprovante: null, posto_revisao_em: null, posto_sem_data: false });
  });
  it('se o comprovante não sobe, nada é gravado e a pessoa é avisada', async () => {
    upload.mockResolvedValue({ error: { message: 'x' } });
    abrir({ modo: 'novo', item: itemDoAtendimento(s) });
    anexar();
    await clicar('Salvar pagamento');
    await waitFor(() => expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ title: 'Não salvo' })));
    expect(mutateAsync).not.toHaveBeenCalled(); expect(fechar).not.toHaveBeenCalled();
  });
  it('desfazer pergunta antes', async () => {
    abrir({ modo: 'corrigir', forma: 'dam', item: itemDoAtendimento({ ...s, dam_paid: true, dam_paid_at: '2026-10-05' }) });
    await clicar('Desfazer pagamento');
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText('Desfazer este pagamento?')).toBeTruthy();
    await clicar('Desfazer pagamento');
    expect(mutateAsync).toHaveBeenCalledWith({ id: 'a1', dam_paid: false, dam_paid_at: null, dam_receipt_url: null });
  });
  it('data com o ano errado não passa', async () => {
    abrir({ modo: 'corrigir', forma: 'dam', item: itemDoAtendimento({ ...s, dam_paid: true, dam_paid_at: '0026-02-19' }) });
    await clicar('Salvar correção');
    expect(screen.getByText('Confira o ano da data.')).toBeTruthy();
    expect(mutateAsync).not.toHaveBeenCalled();
  });
  it('Coordenador registra só o do posto', () => {
    abrir({ modo: 'novo', forma: 'posto', soPosto: true, item: itemDoAtendimento(s) });
    expect(screen.queryByRole('button', { name: 'Por DAM' })).toBeNull();
    expect(screen.getByText(/Fica em revisão/)).toBeTruthy();
  });
});
