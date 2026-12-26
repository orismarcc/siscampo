import { expect, it } from 'vitest';
import { friendlyDbError } from './dbErrors';

it('nome repetido diz do que é, e não fala de CPF', () => {
  const erro = (indice: string) => friendlyDbError({ code: '23505', message: `duplicate key value violates unique constraint "${indice}"` });
  expect(erro('settlements_nome_unico')).toBe('Já existe um assentamento com esse nome.');
  expect(erro('glebas_nome_unico')).toMatch(/gleba/);
  expect(erro('demand_types_nome_unico')).toMatch(/serviço/);
  expect(erro('producers_cpf_key')).toMatch(/CPF/);
});
