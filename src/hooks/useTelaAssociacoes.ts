import { useMemo, useState } from 'react';
import { useAssociacoes, useDispensas, useDocumentosAssociacoes, useItensChecklist } from '@/hooks/useAssociacoes';
import { calcularRegularidade, type Regularidade } from '@/lib/associacoes';

const VISUAL = 'siscampo:associacoes';
/** Tela nova ou a antiga; a escolha fica guardada neste aparelho e vale para a lista e para cada associação. */
export function useVisual() {
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => { try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ } setAntiga(v); };
  return { antiga, trocar };
}

/** O que forma a porcentagem. Só fica pronto com tudo carregado: faltando uma parte, a conta sairia errada. */
export function useDocumentacao(hoje: string) {
  const a = useAssociacoes(), i = useItensChecklist(), d = useDocumentosAssociacoes(), s = useDispensas(), l = [a, i, d, s];
  const pronto = l.every((q) => q.data), falhou = l.some((q) => q.isError);
  const regularidades = useMemo(() => new Map<string, Regularidade>(a.data && i.data && d.data && s.data ? a.data.map((x) => [x.id, calcularRegularidade(x.id, i.data, d.data, s.data)]) : []), [a.data, i.data, d.data, s.data, hoje]); // eslint-disable-line react-hooks/exhaustive-deps
  return { pronto, falhou, tentar: () => { l.forEach((q) => { if (q.isError) void q.refetch(); }); }, associacoes: a.data ?? [], itens: i.data ?? [], documentos: d.data ?? [], dispensas: s.data ?? [], regularidades };
}
