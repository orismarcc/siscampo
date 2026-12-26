/**
 * Editar atendimento sem desfazer o que outra pessoa mudou enquanto a janela estava aberta:
 * vai para o banco só o que a pessoa mudou, e só se ninguém mudou o mesmo campo depois.
 */
export const MUDOU_DEPOIS = 'Este atendimento mudou depois que você abriu a edição. Nada foi gravado. Feche, abra de novo e confira.';

type Registro = Record<string, unknown>;
const nada = (v: unknown) => v === null || v === undefined || v === '' || v === false || v === 0;

/** Igual para quem vê o formulário: vazio, zero e "não" aparecem do mesmo jeito; finalização aparece só como dia. */
function igual(campo: string, a: unknown, b: unknown): boolean {
  if (nada(a) || nada(b)) return nada(a) && nada(b);
  if (campo === 'completed_at') return String(a).slice(0, 10) === String(b).slice(0, 10);
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return a === b;
}

export const soOQueMudou = (antes: Registro, novo: Registro): Registro =>
  Object.fromEntries(Object.entries(novo).filter(([k, v]) => !igual(k, antes[k], v)));

/** Textos e arquivos ficam fora: não vão escritos no endereço da consulta. */
const SEM_CONFERIR = /^(notes|purpose|created_at|.*_url)$/;

interface Consulta<T> { eq(campo: string, valor: any): T; is(campo: string, valor: null): T }
/** Grava só se cada campo mudado ainda está como a pessoa viu. A conferência e a gravação são um passo só no banco. */
export function semMudarDepois<T extends Consulta<T>>(consulta: T, novo: Registro, antes: Registro): T {
  return Object.keys(novo).filter((k) => !SEM_CONFERIR.test(k) && k in antes)
    .reduce((q, k) => (antes[k] === null || antes[k] === undefined ? q.is(k, null) : q.eq(k, antes[k])), consulta);
}
