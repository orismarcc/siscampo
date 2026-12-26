import { Suspense, useRef, useState, type ComponentType } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { MoreHorizontal, Plus, Search } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/servicos/servicos.css';
import { Janela } from '@/components/analises/Janela';
import { Cadastro } from '@/components/servicos/Cadastro';
import { Cartao } from '@/components/servicos/Cartao';
import { Combustivel } from '@/components/servicos/Combustivel';
import { Ficha } from '@/components/servicos/Ficha';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, NumeroVivo, useMoldura } from '@/components/vivo';
import { usePainelAoVivo } from '@/hooks/usePainel';
import { SERVICOS, useFotosDosServicos, useServicos } from '@/hooks/useServicos';
import { useUpdateDemandType } from '@/hooks/useSupabaseData';
import { inteiro } from '@/lib/analises';
import { agrupar, contar, type Quadro, type Servico } from '@/lib/servicos';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const ServicosAntigo = telaSobDemanda(() => import('@/pages/ServicosAntigo') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:servicos';
const QUADROS: { id: Quadro | null; nome: string; tom: string }[] = [
  { id: null, nome: 'Todos', tom: 'verde' }, { id: 'ligados', nome: 'Ligados', tom: 'verde' }, { id: 'esperando', nome: 'Com pedido esperando', tom: 'ambar' }, { id: 'desligados', nome: 'Desligados', tom: 'cinza' },
];

function Garagem({ novo, setNovo }: { novo: boolean; setNovo: (v: boolean) => void }) {
  const qc = useQueryClient(), [url, setUrl] = useSearchParams(), [busca, setBusca] = useState(''), [editando, setEditando] = useState<Servico | null>(null), de = useRef<HTMLElement | null>(null);
  const { data, isLoading, isError, refetch } = useServicos(), { data: fotos = {} } = useFotosDosServicos(data ?? []), mudarServico = useUpdateDemandType();
  usePainelAoVivo();
  const servicos = data ?? [], quadro = QUADROS.find((q) => q.id && q.id === url.get('so'))?.id ?? null, grupos = agrupar(servicos, quadro, busca), aberto = servicos.find((s) => s.id === url.get('servico')) ?? null;
  // Filtro e serviço aberto ficam no endereço: voltar dos atendimentos traz a ficha como estava.
  const mudar = (k: string, v: string | null) => setUrl((u) => { const q = new URLSearchParams(u); if (v === null) q.delete(k); else q.set(k, v); return q; }, { replace: true });
  const fecharFicha = () => mudar('servico', null);

  // A chave responde na hora; se o banco recusar, volta como estava.
  const ligar = async (s: Servico) => {
    const ligado = !s.ligado, n = s.esperando;
    await qc.cancelQueries({ queryKey: SERVICOS });
    qc.setQueryData<Servico[]>(SERVICOS, (l) => l?.map((x) => (x.id === s.id ? { ...x, ligado } : x)));
    try {
      await mudarServico.mutateAsync({ id: s.id, is_active: ligado, aviso: { title: `${s.nome} ${ligado ? 'ligado' : 'desligado'}`, description: ligado ? 'Já aparece em pedidos novos.' : `Não aparece mais em pedidos novos.${n ? (n === 1 ? ' O pedido que espera continua.' : ` Os ${inteiro(n)} pedidos que esperam continuam.`) : ''}` } });
    } catch { void qc.invalidateQueries({ queryKey: SERVICOS }); }
  };
  let i = 0;
  return (
    <>
      <Casas>{QUADROS.map((q) => (
        <button key={q.nome} type="button" aria-pressed={quadro === q.id} onClick={() => mudar('so', quadro === q.id ? null : q.id)} className="vivo-casa an-aperta flex min-h-[72px] flex-col justify-start px-4 py-2.5 text-left transition-colors">
          <b className="block text-[24px] leading-tight tracking-tight">{data ? <NumeroVivo texto={inteiro(contar(servicos, q.id))} /> : '–'}</b><span className="flex items-center gap-2 text-[15px] leading-tight"><span className="srv-ponto" style={{ '--tom': `var(--tom-${q.tom})` } as React.CSSProperties} aria-hidden />{q.nome}</span>
        </button>))}</Casas>
      <div className="relative sm:max-w-[420px]"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Procurar o serviço" placeholder="Procurar o serviço" className="h-[52px] rounded-2xl border-[1.5px] bg-card pl-11 text-base" /></div>

      {isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4">
          <p className="flex-[1_1_240px] font-semibold">{data ? 'Não foi possível atualizar. Estes são os últimos números carregados.' : 'Não foi possível carregar os serviços. Nada foi apagado.'}</p>
          <Button variant="outline" className="vivo-tecla h-12 text-base" onClick={() => refetch()}>Tentar de novo</Button>
        </div>
      )}
      {isLoading ? <div role="status" aria-label="Carregando os serviços" className="srv-gar">{[1, 2, 3, 4, 5, 6].map((n) => <Skeleton key={n} className="h-[150px] rounded-2xl sm:h-[272px]" />)}</div>
        : data && (!grupos.length
          ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center text-foreground/75">{busca.trim() ? `Nada encontrado com "${busca.trim()}".` : !servicos.length ? 'Nenhum serviço cadastrado ainda.' : quadro === 'esperando' ? 'Ninguém esperando.' : quadro === 'desligados' ? 'Nenhum serviço desligado.' : 'Nenhum serviço ligado.'}</p>
          : grupos.map((g) => (
            <section key={g.grupo} aria-label={g.grupo}>
              <h2 className="mb-2.5 mt-1 text-[19px] font-bold tracking-tight">{g.grupo}</h2>
              <ul className="srv-gar">{g.itens.map((s) => <Cartao key={s.id} s={s} i={i++} foto={s.foto ? fotos[s.foto] : undefined} ligar={ligar} abrir={(x, origem) => { de.current = origem; mudar('servico', x.id); }} />)}</ul>
            </section>)))}

      <Janela aberta={!!aberto} fechar={fecharFicha} de={de.current} titulo={aberto?.nome ?? ''}>
        {aberto && <div className="srv"><Ficha key={aberto.id} s={aberto} foto={aberto.foto ? fotos[aberto.foto] : undefined} ligar={ligar} editar={() => setEditando(aberto)} fechar={fecharFicha} /></div>}
      </Janela>
      {(novo || editando) && <Cadastro s={editando} servicos={servicos} fechar={() => { setEditando(null); setNovo(false); }} criado={(id) => { de.current = null; mudar('servico', id); }} />}
    </>
  );
}

function Servicos({ usarAntiga }: { usarAntiga: () => void }) {
  const [url, setUrl] = useSearchParams(), aba = url.get('aba') === 'combustivel' ? 'combustivel' : 'servicos', [novo, setNovo] = useState(false);
  const { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', aba);
  return (
    <div className="srv space-y-4">
      <header className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Serviços</h1>
        {aba === 'servicos' && <Button className="vivo-tecla h-12 px-4 text-base" onClick={() => setNovo(true)}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Novo serviço</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar Serviços antigo</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div ref={caixa} role="group" aria-label="O que mostrar" className="relative flex w-full gap-1 rounded-2xl border-[1.5px] bg-card p-1 min-[420px]:w-max">
        <span ref={moldura} aria-hidden className="vivo-moldura absolute inset-y-1 left-0 rounded-xl bg-primary" />
        {([['servicos', 'Serviços'], ['combustivel', 'Combustível']] as const).map(([id, nome]) => <button key={id} type="button" aria-pressed={aba === id} onClick={() => setUrl(id === 'servicos' ? {} : { aba: id }, { replace: true })} className={cn('relative min-h-[44px] flex-auto rounded-xl px-5 text-[15px] font-semibold transition-colors', aba === id ? 'text-primary-foreground' : 'text-foreground')}>{nome}</button>)}
      </div>
      {aba === 'servicos' ? <Garagem novo={novo} setNovo={setNovo} /> : <Combustivel />}
    </div>
  );
}

export default function DemandTypesPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><ServicosAntigo usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Servicos usarAntiga={() => trocar(true)} /></AppLayout>;
}
