import { OperadorDoAssentamento } from '@/components/atendimentos/OperadorDoAssentamento';
import { useOperators } from '@/hooks/useOperatorData';
import { useDemandTypes, useMachinery, useOperatorDemandTypesMap, useOperatorMachineryMap, useOperatorSettlementsMap, useSettlements } from '@/hooks/useSupabaseData';
import { escolherMaquina } from '@/lib/reatribuicao';

/** A mesma janela de Atendimentos. Só busca os cadastros quando é aberta. */
export default function OperadorDoLugar({ lugar, fechar }: { lugar: string; fechar: () => void }) {
  const { data: lugares } = useSettlements(), { data: operadores } = useOperators(), { data: tipos } = useDemandTypes(), { data: maquinas } = useMachinery();
  const { data: tiposDe } = useOperatorDemandTypesMap(), { data: lugaresDe } = useOperatorSettlementsMap(), { data: maquinasDe } = useOperatorMachineryMap();
  // Espera tudo chegar: com cadastro pela metade, a janela poderia sugerir a pessoa ou a máquina errada.
  if (!lugares || !operadores || !tipos || !maquinas || !tiposDe || !lugaresDe || !maquinasDe) return null;
  const tipo = (id: string) => (tipos as any[]).find((t) => t.id === id);
  return (
    <OperadorDoAssentamento aberto mudarAberto={(v) => { if (!v) fechar(); }} inicial={lugar} assentamentos={lugares as any[]} operadores={operadores as any[]}
      categoriaDoTipo={(t) => tipo(t)?.category} nomeDoTipo={(t) => tipo(t)?.name} tiposDe={tiposDe} lugaresDe={lugaresDe}
      maquinaPara={(s, op) => { const m = escolherMaquina(s, op, maquinasDe, {}).machineryId; return m && (maquinas as any[]).some((x) => x.id === m && x.is_active) ? m : null; }} />
  );
}
