import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage';

const login = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ login, isAssistente: false }) }));

const abrir = () => render(<MemoryRouter><LoginPage /></MemoryRouter>);
const escrever = (senha: string) => {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'maria@exemplo.test' } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: senha } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
};

describe('entrada', () => {
  beforeEach(() => login.mockReset());

  it('senha errada aparece na própria tela e some ao corrigir; o que foi digitado fica', async () => {
    login.mockResolvedValue({ success: false, error: 'Invalid login credentials' });
    abrir(); escrever('errada1');
    expect((await screen.findByRole('alert')).textContent).toBe('Email ou senha incorretos');
    expect((screen.getByLabelText('E-mail') as HTMLInputElement).value).toBe('maria@exemplo.test');
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'outra12' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('não envia senha curta', async () => {
    abrir(); escrever('123');
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(login).not.toHaveBeenCalled();
  });

  it('mostra e esconde a senha, sem enviar o formulário', () => {
    abrir();
    const senha = screen.getByLabelText('Senha') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }));
    expect(senha.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Esconder' }));
    expect(senha.type).toBe('password');
    expect(login).not.toHaveBeenCalled();
  });
});
