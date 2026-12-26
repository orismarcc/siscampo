import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { deveRecarregar, telaSobDemanda } from './telas';

describe('deveRecarregar', () => {
  it('recarrega na primeira falha com sinal', () => expect(deveRecarregar(100_000, null, true)).toBe(true));
  it('não recarrega sem sinal', () => expect(deveRecarregar(100_000, null, false)).toBe(false));
  it('não entra em ciclo: falhou de novo logo em seguida', () => expect(deveRecarregar(100_000, '95000', true)).toBe(false));
  it('volta a recarregar em outra atualização, tempos depois', () => expect(deveRecarregar(100_000, '60000', true)).toBe(true));
});

describe('telaSobDemanda', () => {
  const recarregar = vi.fn();
  const original = window.location;
  beforeEach(() => {
    sessionStorage.clear(); recarregar.mockClear();
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload: recarregar } });
  });
  afterEach(() => { Object.defineProperty(window, 'location', { configurable: true, value: original }); vi.restoreAllMocks(); });

  it('mostra a tela baixada', async () => {
    const Tela = telaSobDemanda(async () => ({ default: () => <p>tela pronta</p> }));
    render(<Suspense fallback={<p>abrindo</p>}><Tela /></Suspense>);
    expect(await screen.findByText('tela pronta')).toBeTruthy();
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('arquivo sumiu numa atualização: recarrega uma vez', async () => {
    const Tela = telaSobDemanda(() => Promise.reject(new Error('404')));
    render(<Suspense fallback={<p>abrindo</p>}><Tela /></Suspense>);
    await waitFor(() => expect(recarregar).toHaveBeenCalledTimes(1));
  });

  it('falhou de novo depois de recarregar: avisa em vez de insistir', async () => {
    sessionStorage.setItem('siscampo:recarregou-em', String(Date.now()));
    const Tela = telaSobDemanda(() => Promise.reject(new Error('404')));
    render(<Suspense fallback={<p>abrindo</p>}><Tela /></Suspense>);
    expect(await screen.findByText('Não foi possível abrir esta tela')).toBeTruthy();
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('sem sinal: avisa e não recarrega', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const Tela = telaSobDemanda(() => Promise.reject(new Error('sem rede')));
    render(<Suspense fallback={<p>abrindo</p>}><Tela /></Suspense>);
    expect(await screen.findByText('Você está sem internet')).toBeTruthy();
    expect(recarregar).not.toHaveBeenCalled();
  });
});
