import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ajudaDaPagina, usandoTelaAntiga } from './ajuda';

const app = readFileSync('src/App.tsx', 'utf8');
const abas = [...readFileSync('src/pages/FrotaPage.tsx', 'utf8').matchAll(/value: '(\w+)', label/g)].map((m) => m[1]);
// O EcoAção é uma demonstração pública com o próprio "Como funciona".
const rotas = [...app.matchAll(/<Route path="([^"]+)" element=\{(?!<Navigate|<HomeRedirect)/g)].map((m) => m[1]).filter((r) => !['*', '/ecoacao'].includes(r));

describe('ajuda de cada página', () => {
  it('toda página do sistema tem a sua', () => {
    expect(rotas.length).toBeGreaterThan(20);
    expect(rotas.filter((r) => !ajudaDaPagina(r.replace(/:\w+/g, 'x')))).toEqual([]);
  });
  it('cada aba da Frota tem a sua; o Assistente de Campo vê só a dos veículos', () => {
    expect(abas.length).toBe(6);
    expect(new Set(abas.map((a) => ajudaDaPagina('/frota', a === 'veiculos' ? '' : `?aba=${a}`)!.nome)).size).toBe(6);
    expect(ajudaDaPagina('/frota', '?aba=multas', true)!.nome).toBe('Veículos e máquinas');
  });
  it('avisa quem está em uma tela antiga', () => {
    localStorage.setItem('siscampo:dams', 'antiga');
    expect(usandoTelaAntiga('/dam')).toBe(true);
    expect(usandoTelaAntiga('/producers')).toBe(false);
    localStorage.removeItem('siscampo:dams');
    expect(usandoTelaAntiga('/dam')).toBe(false);
  });
});
