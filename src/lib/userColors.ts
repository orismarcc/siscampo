/**
 * userColors.ts — cor padrão por usuário que cadastra registros.
 * Usado para colorir "quem cadastrou" em Entregas e Atendimentos.
 * Casa pelo código de uma palavra do nome (sem acento/caixa). Quem não estiver mapeado
 * usa a cor neutra padrão.
 */
import { normalizeText } from './text';

/** Código curto de um texto. O repositório é público: aqui não ficam nomes nem e-mails da equipe. */
export function codigo(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return h >>> 0;
}

interface Rule { match: number; className: string }

// Ordem importa: a primeira regra que casar vence.
const RULES: Rule[] = [
  { match: 432303052, className: 'text-blue-600' },              // azul
  { match: 1055190635, className: 'text-pink-500' },              // rosa
  { match: 2664680361,   className: 'text-red-600' },              // vermelho
  { match: 3907166367,  className: 'text-zinc-900 dark:text-zinc-100' }, // preto
];

/** Classe de cor (texto) para o nome de quem cadastrou. */
export function getUserColorClass(name: string | null | undefined): string {
  const n = normalizeText(name);
  if (n) {
    const palavras = n.split(/[^a-z0-9]+/).map(codigo);
    for (const r of RULES) if (palavras.includes(r.match)) return r.className;
  }
  return 'text-muted-foreground';
}
