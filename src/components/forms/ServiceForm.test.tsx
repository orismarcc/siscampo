import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ServiceForm } from './ServiceForm';

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const servico = () => ({ producerId: U(1), demandTypeId: U(2), scheduledDate: new Date('2026-12-01T12:00:00'), status: 'pending', notes: 'antes' });
const dados = {
  producers: [{ id: U(1), name: 'ANA TESTE', cpf: '00000000000', phone: '', settlementId: U(3), locationId: '', createdAt: new Date() }],
  settlements: [{ id: U(3), name: 'PA Teste', createdAt: new Date() }], locations: [],
  demandTypes: [{ id: U(2), name: 'Grade Teste', isActive: true, category: 'patrulha_mecanizada', createdAt: new Date() }],
} as any;
const tela = (service: any, onSubmit: any, onOpenChange = vi.fn()) => <QueryClientProvider client={cliente}><ServiceForm open onOpenChange={onOpenChange} service={service} onSubmit={onSubmit} {...dados} /></QueryClientProvider>;
const cliente = new QueryClient();
const observacao = () => document.querySelector<HTMLTextAreaElement>('textarea[name="notes"]')!;

describe('Editar atendimento', () => {
  it('a página se atualizar por trás não apaga o que foi digitado', () => {
    const s = servico(), { rerender } = render(tela(s, vi.fn()));
    fireEvent.change(observacao(), { target: { value: 'digitando' } });
    rerender(tela(s, vi.fn()));
    expect(observacao().value).toBe('digitando');
  });
  it('se o banco recusar, a janela continua aberta com o que foi digitado', async () => {
    const enviar = vi.fn(async () => false), fechar = vi.fn();
    render(tela(servico(), enviar, fechar));
    fireEvent.change(observacao(), { target: { value: 'digitado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    expect(fechar).not.toHaveBeenCalled();
    expect(observacao().value).toBe('digitado');
  });
  it('dois toques gravam uma vez só; depois de gravar, fecha', async () => {
    let soltar!: (v: boolean) => void;
    const enviar = vi.fn(() => new Promise<boolean>((r) => { soltar = r; })), fechar = vi.fn();
    render(tela(servico(), enviar, fechar));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvando…' }));
    expect(enviar).toHaveBeenCalledTimes(1);
    await act(async () => soltar(true));
    await waitFor(() => expect(fechar).toHaveBeenCalledWith(false));
  });
});
