import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BarrasDosMeses, Destaque, DestaqueNumero, NumeroVivo, useNovos } from '.';

describe('movimento das telas', () => {
  it('o número que gira continua legível por inteiro e mostra os algarismos certos', async () => {
    const { container, rerender } = render(<NumeroVivo texto="R$ 4.969,45" />);
    expect(screen.getByText('R$ 4.969,45')).toBeInTheDocument();
    const giros = () => [...container.querySelectorAll<HTMLElement>('.r > span')].map((s) => s.style.getPropertyValue('--d')).join('');
    await act(() => new Promise((r) => requestAnimationFrame(() => r(undefined))));
    expect(giros()).toBe('496945');
    rerender(<NumeroVivo texto="R$ 14.969,45" />);
    expect(giros()).toBe('1496945');
  });
  it('o cartão principal mostra o número certo e a luz dá outra volta só quando ele muda', () => {
    const cartao = (n: string) => <Destaque valor={n}><DestaqueNumero texto={n} legenda="atendimentos" /></Destaque>;
    const { container, rerender } = render(cartao('38'));
    const luz = container.querySelector('.vivo-contorno');
    rerender(cartao('38')); expect(container.querySelector('.vivo-contorno')).toBe(luz);
    rerender(cartao('39')); expect(container.querySelector('.vivo-contorno')).not.toBe(luz);
    expect(container.querySelector('[data-numero] .sr-only')?.textContent).toBe('39'); expect(screen.getByText('atendimentos')).toBeInTheDocument();
  });
  it('mês que ainda não chegou não pode ser escolhido', () => {
    const escolher = vi.fn();
    render(<BarrasDosMeses escolhido={0} escolher={escolher} barras={[{ id: 0, nome: 'janeiro', valor: 3, rotulo: 3, descricao: 'janeiro: 3' }, { id: 1, nome: 'fevereiro', valor: 5, rotulo: 5, descricao: 'fevereiro: 5' }, { id: 2, nome: 'março', valor: 0, rotulo: 0, descricao: 'março: 0', futuro: true }]} />);
    screen.getByRole('button', { name: 'março: 0' }).click(); expect(escolher).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'fevereiro: 5' }).click(); expect(escolher).toHaveBeenCalledWith(1);
  });
  it('destaca só quem entrou agora, não outro mês nem o "Mostrar mais"', () => {
    const { result, rerender } = renderHook(({ ids, chave }) => useNovos(ids, chave), { initialProps: { ids: ['a', 'b'], chave: 'dez' } });
    expect(result.current.size).toBe(0);
    rerender({ ids: ['n', 'a', 'b'], chave: 'dez' }); expect([...result.current]).toEqual(['n']);
    rerender({ ids: ['n', 'a', 'b', 'c', 'd'], chave: 'dez' }); expect([...result.current]).toEqual(['n']);
    rerender({ ids: ['x', 'y'], chave: 'nov' }); expect(result.current.has('x')).toBe(false);
  });
});
