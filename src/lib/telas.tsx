// Cada tela do escritório é baixada só quando a pessoa a abre.
//
// O que o operador usa no campo (entrada, Meus Atendimentos e Configurações)
// NÃO passa por aqui: continua no arquivo principal, que o celular já guarda.
import { lazy, type ComponentType } from 'react';

const CHAVE = 'siscampo:recarregou-em';
const ESPERA_ENTRE_RECARGAS = 30_000;

type Modulo = { default: ComponentType };

/** Aparece quando a tela não pôde ser baixada (sem sinal ou servidor fora). */
export function TelaNaoBaixada() {
  const semSinal = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <div role="alert" className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-semibold">{semSinal ? 'Você está sem internet' : 'Não foi possível abrir esta tela'}</p>
      <p className="text-sm text-muted-foreground max-w-sm">
        {semSinal
          ? 'Esta tela ainda não foi aberta neste aparelho. Ela abre assim que o sinal voltar.'
          : 'Confira a internet e tente de novo.'}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => window.history.back()} className="px-4 py-2 rounded-lg border font-medium">Voltar</button>
        <button type="button" onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium">Tentar de novo</button>
      </div>
    </div>
  );
}

/**
 * Quem deixou o sistema aberto durante uma atualização pede um arquivo que não
 * existe mais. Recarregar uma vez traz a versão nova já na tela pedida; se
 * falhar de novo em seguida, mostra o aviso em vez de recarregar sem parar.
 */
export function deveRecarregar(agora: number, ultima: string | null, temSinal: boolean) {
  return temSinal && !(ultima && agora - Number(ultima) < ESPERA_ENTRE_RECARGAS);
}

function aoFalhar(): Modulo | Promise<Modulo> {
  let ultima: string | null = null;
  let podeGuardar = true;
  try { ultima = sessionStorage.getItem(CHAVE); } catch { podeGuardar = false; }
  if (podeGuardar && deveRecarregar(Date.now(), ultima, navigator.onLine)) {
    try { sessionStorage.setItem(CHAVE, String(Date.now())); } catch { return { default: TelaNaoBaixada }; }
    window.location.reload();
    return new Promise<Modulo>(() => { /* a página está recarregando */ });
  }
  return { default: TelaNaoBaixada };
}

/** Tela baixada ao abrir; `baixar()` adianta o download (ex.: dedo ou mouse no menu). */
export function telaSobDemanda(buscar: () => Promise<Modulo>) {
  const Tela = lazy(() => buscar().catch(aoFalhar));
  return Object.assign(Tela, { baixar: () => { buscar().catch(() => { /* tenta de novo ao abrir */ }); } });
}

const VitrinePage = telaSobDemanda(() => import('@/modules/vitrine/VitrinePage'));

export const telas = {
  '/dashboard': telaSobDemanda(() => import('@/pages/DashboardPage')),
  '/analytics': telaSobDemanda(() => import('@/pages/AnalyticsPage')),
  '/deliveries': telaSobDemanda(() => import('@/pages/DeliveriesPage')),
  '/services': telaSobDemanda(() => import('@/pages/ServicesPage')),
  '/producers': telaSobDemanda(() => import('@/pages/ProducersPage')),
  '/dam': telaSobDemanda(() => import('@/pages/DAMPage')),
  '/oficios': telaSobDemanda(() => import('@/pages/OficiosPage')),
  '/oficios/editor': telaSobDemanda(() => import('@/pages/OficioEditorPage')),
  '/operators': telaSobDemanda(() => import('@/pages/OperatorsPage')),
  '/demand-types': telaSobDemanda(() => import('@/pages/DemandTypesPage')),
  '/settlements': telaSobDemanda(() => import('@/pages/SettlementsPage')),
  '/associacoes': telaSobDemanda(() => import('@/pages/AssociacoesPage')),
  '/associacoes/:id': telaSobDemanda(() => import('@/pages/AssociacaoPage')),
  '/frota': telaSobDemanda(() => import('@/pages/FrotaPage')),
  '/caderno': telaSobDemanda(() => import('@/pages/CadernoPage')),
  '/minhas-viagens': telaSobDemanda(() => import('@/pages/MinhasViagensPage')),
  '/patrimony': telaSobDemanda(() => import('@/pages/PatrimonyPage')),
  '/conecta-confresa': VitrinePage,
  '/sefaz': telaSobDemanda(() => import('@/pages/SEFAZPage')),
  '/calendar': telaSobDemanda(() => import('@/pages/CalendarPage')),
  '/audit': telaSobDemanda(() => import('@/pages/AuditPage')),
  '/field-services': telaSobDemanda(() => import('@/pages/FieldServicesPage')),
  '/import': telaSobDemanda(() => import('@/pages/ImportServicesPage')),
  '/transparencia': telaSobDemanda(() => import('@/pages/TransparenciaPage')),
  '/ecoacao': telaSobDemanda(() => import('@/pages/EcoAcaoPage')),
};

/** Adianta o download da tela de um item do menu, se ela for sob demanda. */
export function adiantarTela(caminho: string) {
  (telas as Record<string, { baixar: () => void } | undefined>)[caminho]?.baixar();
}
