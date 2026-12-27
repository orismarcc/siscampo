import { Suspense, useRef, useState } from 'react';
import { ChevronRight, MoreHorizontal, Smartphone } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import '@/components/analises/analises.css';
import { Janela } from '@/components/analises/Janela';
import { MeusDados, NoCelular, Retrato, TrocarSenha } from '@/components/configuracoes/Conta';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Destaque } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { telaSobDemanda } from '@/lib/telas';
// Fica no arquivo principal, como esta: o operador abre sem internet.
import ConfiguracoesAntiga from './ConfiguracoesAntiga';

const Documentos = telaSobDemanda(() => import('@/components/configuracoes/Documentos'));
const VISUAL = 'siscampo:configuracoes', TITULOS = { dados: 'Meus dados', senha: 'Trocar senha', celular: 'Siscampo no celular' };
type Assunto = keyof typeof TITULOS;

function Telas({ usarAntiga }: { usarAntiga: () => void }) {
  const { profile, hasRole, isFullAdmin } = useAuth(), { toast } = useToast(), pwa = usePWAInstall();
  const [url, setUrl] = useSearchParams(), nav = useNavigate(), local = useLocation(), de = useRef<HTMLElement | null>(null);
  const pedido = url.get('ver'), assunto = (Object.keys(TITULOS) as Assunto[]).find((a) => a === pedido) ?? null;
  // O botão Voltar do celular fecha a janela.
  const abrir = (a: Assunto, alvo: HTMLElement) => { de.current = alvo; setUrl({ ver: a }, { state: { daqui: true } }); };
  const fechar = () => { if ((local.state as { daqui?: boolean } | null)?.daqui) nav(-1); else setUrl({}, { replace: true }); };
  const pronto = (aviso?: string) => { fechar(); if (aviso) toast({ title: aviso }); };
  const nome = profile?.name || 'Usuário', funcao = hasRole('admin') ? profile?.job_title || 'Equipe interna' : hasRole('motorista') ? 'Motorista' : 'Operador';
  return (
    <div className="space-y-4">
      <header className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Configurações</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      <Destaque valor={nome} className="!pb-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-[1_1_260px] items-center gap-4">
            <Retrato nome={nome} foto={profile?.avatar_url} className="h-[84px] w-[84px] rounded-3xl text-3xl sm:h-[92px] sm:w-[92px]" />
            <div className="min-w-0"><h2 className="break-words text-[23px] font-bold leading-tight tracking-tight">{nome}</h2><p className="mt-1 w-fit rounded-lg bg-primary/10 px-2.5 py-0.5 text-[15px] font-semibold text-primary">{funcao}</p><p className="mt-1.5 text-[15px] text-foreground/75 [overflow-wrap:anywhere]">{profile?.email}</p></div>
          </div>
          <div className="flex w-full flex-wrap gap-2.5 sm:w-auto sm:flex-col">{([['dados', 'Editar dados'], ['senha', 'Trocar senha']] as const).map(([a, t]) => <Button key={a} variant="outline" className="vivo-tecla h-12 flex-[1_1_130px] bg-card text-base sm:flex-none sm:px-7" onClick={(e) => abrir(a, e.currentTarget)}>{t}</Button>)}</div>
        </div>
      </Destaque>
      <button type="button" onClick={(e) => abrir('celular', e.currentTarget)} className="vivo-linha flex min-h-[72px] w-full items-center gap-3.5 rounded-2xl border-[1.5px] bg-card px-4 py-3 text-left">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Smartphone className="gesto-gira vivo-gesto h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><strong className="block leading-snug">Siscampo no celular</strong><span className="text-[15px] text-foreground/75">{pwa.isInstalled ? 'Já está na tela inicial' : 'Colocar na tela inicial'}</span></span>
        <span className="flex items-center gap-1 font-semibold text-primary">Abrir<ChevronRight aria-hidden className="gesto-anda vivo-gesto h-5 w-5" /></span>
      </button>
      {isFullAdmin && <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}><Documentos /></Suspense>}
      <Janela aberta={!!assunto} fechar={fechar} de={de.current} titulo={assunto ? TITULOS[assunto] : ''}>
        {assunto === 'dados' && <MeusDados funcao={funcao} pronto={pronto} />}
        {assunto === 'senha' && <TrocarSenha pronto={pronto} />}
        {assunto === 'celular' && <NoCelular pwa={pwa} />}
      </Janela>
    </div>
  );
}

export default function SettingsPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => { try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ } setAntiga(v); };
  return antiga ? <ConfiguracoesAntiga usarNova={() => trocar(false)} /> : <AppLayout><Telas usarAntiga={() => trocar(true)} /></AppLayout>;
}
