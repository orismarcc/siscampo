import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const b = vi.hoisted(() => ({ avisos: [] as any[], falha: false }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push(t); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/lib/jpegSemMetadados', () => ({ otimizarComprovanteDam: async (f: File) => f }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({ upload: async () => ({ error: b.falha ? { message: 'caiu' } : null }), getPublicUrl: () => ({ data: { publicUrl: 'https://exemplo.local/nova.jpg' } }) }) } } }));
import { friendlyDbError } from '@/lib/dbErrors';
import { PatrimonyForm, lerValorDoBem } from './PatrimonyForm';

const bem = { id: 'b1', name: 'Trator de teste', patrimony_number: 'T-1', description: null, value: 206400, current_value: 180250.5, category: 'Veículo', acquisition_date: '2026-01-10', written_off: false, condition: 'bom' as const, image_url: 'https://exemplo.local/antiga.jpg' };
const abrir = () => { const salvar = vi.fn(), mudar = vi.fn(); render(<PatrimonyForm open onOpenChange={mudar} item={bem} onSubmit={salvar} />); return { salvar, mudar }; };
const enviar = () => fireEvent.submit(document.querySelector('form')!);
beforeEach(() => { b.avisos = []; b.falha = false; });

describe('valor do bem', () => {
  it.each([['206.400,00', 206400], ['1.250.000,50', 1250000.5], ['206.400', 206400], ['R$ 4.300,00', 4300], ['420', 420], ['420,5', 420.5], ['420.50', 420.5], ['0', 0], ['', null]])('%s', (texto, n) => { expect(lerValorDoBem(texto)).toBe(n); });
  it.each(['abc', '1,2,3', '-5'])('%s não é valor', (t) => { expect(lerValorDoBem(t)).toBeNaN(); });

  it('abrir e salvar sem mexer não muda os valores', async () => {
    const { salvar } = abrir(); enviar();
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0][0]).toMatchObject({ value: 206400, current_value: 180250.5, image_url: 'https://exemplo.local/antiga.jpg' });
  });
  it('valor que não dá para ler não é salvo', () => {
    const { salvar, mudar } = abrir();
    fireEvent.change(screen.getByLabelText('Valor de aquisição (R$)'), { target: { value: '1,2,3' } }); enviar();
    expect(b.avisos[0].title).toBe('Confira o valor'); expect(salvar).not.toHaveBeenCalled(); expect(mudar).not.toHaveBeenCalled();
  });
  it('se a foto não sobe, nada é salvo e a janela continua aberta', async () => {
    b.falha = true; const { salvar, mudar } = abrir();
    fireEvent.change(document.querySelectorAll('input[type=file]')[1], { target: { files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] } });
    await screen.findByAltText('Foto 2'); enviar();
    await waitFor(() => expect(b.avisos[0]?.title).toBe('A foto não foi enviada'));
    expect(salvar).not.toHaveBeenCalled(); expect(mudar).not.toHaveBeenCalled();
  });
  it('número repetido fala de bem, não de CPF', () => {
    expect(friendlyDbError({ code: '23505', message: 'duplicate key value violates unique constraint "patrimony_patrimony_number_key"' })).toBe('Já existe um bem com este número de patrimônio.');
  });
});
