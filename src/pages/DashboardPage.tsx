import { Suspense, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal, Plus } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { FinalizadosDoMes } from '@/components/painel/FinalizadosDoMes';
import { NoCampo } from '@/components/painel/NoCampo';
import { OndeEsperam } from '@/components/painel/OndeEsperam';
import { PedeAtencao } from '@/components/painel/PedeAtencao';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { usePainel, usePainelAoVivo } from '@/hooks/usePainel';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const PainelAntigo = telaSobDemanda(() => import('@/pages/PainelAntigo') as any) as unknown as ComponentType<{ usarNovo: () => void }>;
const VISUAL = 'siscampo:painel';

function Painel({ usarAntigo }: { usarAntigo: () => void }) {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const { data, isError, refetch, isPlaceholderData } = usePainel(ano);
  usePainelAoVivo();

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-2">
        <h1 className="flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Painel</h1>
        <Button asChild variant="outline" className="h-12 bg-card"><Link to="/services?novo=1"><Plus className="mr-2 h-5 w-5" />Novo atendimento</Link></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntigo}>Usar o painel antigo</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>

      {isError && (
        <div role="alert" className="rounded-xl border bg-card p-6 text-center">
          <p className="font-semibold">{data ? 'Sem conexão: estes são os últimos números carregados.' : 'Não foi possível carregar o Painel.'}</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>Tentar de novo</Button>
        </div>
      )}
      {!data && !isError && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" role="status" aria-label="Carregando o Painel">
          <div className="space-y-5"><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-52 rounded-xl" /></div><Skeleton className="h-80 rounded-xl" />
        </div>
      )}
      {data && (
        // Uma coluna no celular, nesta ordem; na tela larga, o campo fica ao lado.
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:grid-rows-[auto_auto_1fr] xl:gap-x-5">
          <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
            <FinalizadosDoMes ano={ano} anos={[...new Set([anoAtual, ...data.anos])].sort((a, b) => b - a)} meses={data.meses} mudarAno={setAno} />
          </div>
          <PedeAtencao visitas={data.visitas} />
          <div className="xl:col-start-2 xl:row-span-3 xl:row-start-1"><NoCampo ids={data.campo} manutencoes={data.manutencoes} /></div>
          <OndeEsperam lugares={data.lugares} />
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  // Painel novo ou o antigo; a escolha fica guardada neste aparelho.
  const [antigo, setAntigo] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntigo(v);
  };
  if (antigo) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><PainelAntigo usarNovo={() => trocar(false)} /></Suspense>;
  return <AppLayout><Painel usarAntigo={() => trocar(true)} /></AppLayout>;
}
