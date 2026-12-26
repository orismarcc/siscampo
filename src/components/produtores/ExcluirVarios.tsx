import { useMemo, useState } from 'react';
import { Janela } from '@/components/analises/Janela';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useExcluirProdutores, useProdutores } from '@/hooks/useProdutores';

/** Limpa cadastros sem uso. Quem tem atendimento ou entrega nem aparece aqui. */
export function ExcluirVarios({ fechar }: { fechar: () => void }) {
  const { data, isError, refetch } = useProdutores({ quadro: 'nunca' }, null), livres = useMemo(() => data?.itens.filter((p) => p.sem_historico), [data]);
  const [marcados, setMarcados] = useState<Set<string>>(new Set()), [confirmar, setConfirmar] = useState(false), excluir = useExcluirProdutores();
  const ids = (livres ?? []).filter((p) => marcados.has(p.id)).map((p) => p.id), n = ids.length, todos = !!livres?.length && n === livres.length;
  const marcar = (id: string) => setMarcados((s) => { const x = new Set(s); if (!x.delete(id)) x.add(id); return x; });
  return (
    <Janela aberta fechar={fechar} titulo="Excluir vários" pe={<Button variant="destructive" className="vivo-tecla text-base" disabled={!n || excluir.isPending} onClick={() => setConfirmar(true)}>{n ? `Excluir ${n === 1 ? '1 cadastro' : `${n} cadastros`}` : 'Marque quem excluir'}</Button>}>
      <div className="pro">
        <p className="mb-3 text-foreground/75">Só aparece quem não tem nenhum atendimento nem entrega.</p>
        {isError && !data ? <p role="alert">Não foi possível carregar. <button type="button" className="min-h-11 font-semibold underline" onClick={() => refetch()}>Tentar de novo</button></p>
          : !livres ? <Skeleton className="h-40 rounded-xl" /> : !livres.length ? <p className="rounded-xl border-[1.5px] border-dashed p-4">Nenhum cadastro sem histórico.</p> : (
            <div className="grid gap-2">
              <label className="pro-op"><input type="checkbox" checked={todos} onChange={() => setMarcados(new Set(todos ? [] : livres.map((p) => p.id)))} />Marcar todos ({livres.length})</label>
              {livres.map((p) => <label key={p.id} className="pro-op py-2"><input type="checkbox" checked={marcados.has(p.id)} onChange={() => marcar(p.id)} /><span className="min-w-0 break-words leading-tight">{p.nome}<span className="block text-[15px] font-normal text-foreground/75">{p.lugar ?? 'Sem assentamento'}</span></span></label>)}
            </div>)}
      </div>
      <ConfirmDialog open={confirmar} onOpenChange={setConfirmar} title={n === 1 ? 'Excluir 1 cadastro?' : `Excluir ${n} cadastros?`} description="Apaga também as propriedades e as fotos de cada um. Não dá para desfazer." confirmLabel="Excluir" variant="destructive" onConfirm={() => excluir.mutate(ids, { onSuccess: () => setMarcados(new Set()) })} />
    </Janela>
  );
}
