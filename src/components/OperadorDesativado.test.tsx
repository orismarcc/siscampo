import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OperadorDesativado } from './OperadorDesativado';

vi.mock('@/hooks/useOperatorData', () => ({
  useOperators: () => ({ data: [{ id: 'ativo', is_active: true }, { id: 'saiu', is_active: false }] }),
}));
const aviso = () => screen.queryByText(/Operador desativado/);

describe('aviso de operador desativado', () => {
  it.each(['pending', 'proximo', 'in_progress'])('aparece no atendimento aberto (%s)', (status) => {
    render(<OperadorDesativado operatorId="saiu" status={status} />);
    expect(aviso()).not.toBeNull();
  });
  it.each([
    ['operador ativo', 'ativo', 'pending'], ['sem operador', null, 'pending'],
    ['operador fora da lista', 'outro', 'pending'], ['finalizado', 'saiu', 'completed'], ['cancelado', 'saiu', 'cancelled'],
  ])('não aparece: %s', (_c, id, status) => {
    render(<OperadorDesativado operatorId={id} status={status as string} />);
    expect(aviso()).toBeNull();
  });
});
