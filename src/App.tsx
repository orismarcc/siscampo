// App entry point
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { Suspense, useEffect } from "react";

import LoginPage from "./pages/LoginPage";
import SettingsPage from "./pages/SettingsPage";
import OperatorPage from "./pages/OperatorPage";
import NotFound from "./pages/NotFound";
import { AppLayout } from "@/components/layout/AppLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { telas } from "@/lib/telas";
import { OFICIOS_HABILITADO, CONECTA_CONFRESA_HABILITADO } from "@/lib/funcionalidades";

// Entrada, Meus Atendimentos e Configurações ficam no arquivo principal: o
// operador precisa delas sem sinal. As demais são baixadas ao abrir (lib/telas).
const DashboardPage = telas['/dashboard'];
const ServicesPage = telas['/services'];
const ProducersPage = telas['/producers'];
const OperatorsPage = telas['/operators'];
const DemandTypesPage = telas['/demand-types'];
const SettlementsPage = telas['/settlements'];
const FrotaPage = telas['/frota'];
const AnalyticsPage = telas['/analytics'];
const CalendarPage = telas['/calendar'];
const DeliveriesPage = telas['/deliveries'];
const ImportServicesPage = telas['/import'];
const FieldServicesPage = telas['/field-services'];
const DAMPage = telas['/dam'];
const PatrimonyPage = telas['/patrimony'];
const SEFAZPage = telas['/sefaz'];
const AuditPage = telas['/audit'];
const TransparenciaPage = telas['/transparencia'];
// EcoAção: demonstração pública de denúncia ambiental (dados só no aparelho)
const EcoAcaoPage = telas['/ecoacao'];
const VitrinePage = telas['/conecta-confresa'];
const OficiosPage = telas['/oficios'];
const OficioEditorPage = telas['/oficios/editor'];
const AssociacoesPage = telas['/associacoes'];
const MinhasViagensPage = telas['/minhas-viagens'];
const CadernoPage = telas['/caderno'];
const AssociacaoPage = telas['/associacoes/:id'];

const queryClient = new QueryClient();

const Loading = () => <div className="min-h-screen flex items-center justify-center">Carregando...</div>;

// Enquanto a tela é baixada, o topo e o menu continuam no lugar.
const AbrindoTela = () => (
  <AppLayout>
    <div className="space-y-4" role="status" aria-label="Abrindo a tela">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  </AppLayout>
);

// Página inicial por perfil: equipe interna → Dashboard; Assistente de Campo →
// Atendimentos; operador → Meus Atendimentos.
// Motorista (só dirige) → Minhas viagens.
function homeFor(isAdmin: boolean, isAssistente: boolean, isMotorista = false, isAssociacao = false) {
  if (isAssociacao) return '/caderno';
  if (isMotorista) return '/minhas-viagens';
  if (!isAdmin) return '/operator';
  return isAssistente ? '/field-services' : '/dashboard';
}

// Só decide o destino DEPOIS de carregar o papel do usuário — antes, com o papel
// ainda nulo, a equipe interna caía em /operator.
function HomeRedirect() {
  const { isAuthenticated, isLoading, hasRole, isAssistente } = useAuth();
  if (isLoading) return <Loading />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={homeFor(hasRole('admin'), isAssistente, hasRole('motorista'), hasRole('associacao'))} replace />;
}

function ProtectedRoute({ children, adminOnly = false, fullAdminOnly = false, assistenteOk = false, operatorOnly = false, motoristaOk = false, associacaoOnly = false }: { associacaoOnly?: boolean; children: React.ReactNode; adminOnly?: boolean; fullAdminOnly?: boolean; assistenteOk?: boolean; operatorOnly?: boolean; motoristaOk?: boolean }) {
  const { isAuthenticated, isLoading, hasRole, isFullAdmin, isAssistente } = useAuth();

  if (isLoading) return <Loading />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  // Presidente ou colaborador de associação: só o caderno. E o caderno é só deles.
  if (hasRole('associacao') !== associacaoOnly) return <Navigate to={homeFor(hasRole('admin'), isAssistente, hasRole('motorista'), hasRole('associacao'))} replace />;
  // Motorista: só Minhas viagens (e o próprio perfil).
  if (hasRole('motorista') && !motoristaOk) return <Navigate to="/minhas-viagens" replace />;
  // Área do operador: equipe interna é levada à sua página inicial.
  if (operatorOnly && hasRole('admin')) return <Navigate to={homeFor(true, isAssistente)} replace />;
  if ((adminOnly || fullAdminOnly) && !hasRole('admin')) return <Navigate to="/operator" replace />;
  // Assistente de Campo: só acessa as áreas liberadas (Maquinários e Atendimentos por operador).
  if (isAssistente && !assistenteOk) return <Navigate to="/field-services" replace />;
  // DAM e afins: só admin pleno (Secretário/Diretor/Supervisor), não Coordenador.
  if (fullAdminOnly && !isFullAdmin) return <Navigate to="/dashboard" replace />;

  return <Suspense fallback={<AbrindoTela />}>{children}</Suspense>;
}

function AppRoutes() {
  const { isAuthenticated, hasRole } = useAuth();

  // Quem vai a campo leva "Minhas viagens" já baixada, para abrir sem sinal.
  const vaiACampo = isAuthenticated && (hasRole('operator') || hasRole('motorista'));
  useEffect(() => {
    if (!vaiACampo) return;
    const baixar = () => telas['/minhas-viagens'].baixar();
    const t = setTimeout(baixar, 3000);
    window.addEventListener('online', baixar);
    return () => { clearTimeout(t); window.removeEventListener('online', baixar); };
  }, [vaiACampo]);

  return (
    <Routes>
      {/* Não autenticado: LoginPage permanece montada mesmo durante a tentativa de login. */}
      <Route path="/login" element={isAuthenticated ? <HomeRedirect /> : <LoginPage />} />
      <Route path="/" element={<HomeRedirect />} />
      {/* Público (sem login): só números agregados */}
      <Route path="/transparencia" element={<Suspense fallback={<Loading />}><TransparenciaPage /></Suspense>} />
      <Route path="/ecoacao" element={<Suspense fallback={<Loading />}><EcoAcaoPage /></Suspense>} />

      {/* Admin Routes */}
      <Route path="/dashboard" element={<ProtectedRoute adminOnly><DashboardPage /></ProtectedRoute>} />
      <Route path="/services" element={<ProtectedRoute adminOnly><ServicesPage /></ProtectedRoute>} />
      <Route path="/producers" element={<ProtectedRoute adminOnly><ProducersPage /></ProtectedRoute>} />
      <Route path="/operators" element={<ProtectedRoute adminOnly><OperatorsPage /></ProtectedRoute>} />
      <Route path="/demand-types" element={<ProtectedRoute adminOnly><DemandTypesPage /></ProtectedRoute>} />
      <Route path="/settlements" element={<ProtectedRoute adminOnly><SettlementsPage /></ProtectedRoute>} />
      <Route path="/frota" element={<ProtectedRoute adminOnly assistenteOk><FrotaPage /></ProtectedRoute>} />
      {/* Endereços antigos da frota (Frotas, Trânsito, Manutenções) → Frota unificada */}
      <Route path="/machinery" element={<Navigate to="/frota" replace />} />
      <Route path="/transito" element={<Navigate to="/frota?aba=multas" replace />} />
      {/* Conecta Confresa: guardado para lançar depois (lib/funcionalidades.ts). */}
      {CONECTA_CONFRESA_HABILITADO && <Route path="/conecta-confresa" element={<ProtectedRoute adminOnly><VitrinePage /></ProtectedRoute>} />}
      {/* Endereço antigo (Fase 1) → novo nome */}
      {CONECTA_CONFRESA_HABILITADO && <Route path="/agricultura-familiar" element={<Navigate to="/conecta-confresa" replace />} />}
      <Route path="/field-services" element={<ProtectedRoute adminOnly assistenteOk><FieldServicesPage /></ProtectedRoute>} />
      <Route path="/maintenance" element={<Navigate to="/frota?aba=manutencoes" replace />} />
      <Route path="/analytics" element={<ProtectedRoute adminOnly><AnalyticsPage /></ProtectedRoute>} />
      <Route path="/calendar" element={<ProtectedRoute adminOnly><CalendarPage /></ProtectedRoute>} />
      <Route path="/deliveries" element={<ProtectedRoute adminOnly><DeliveriesPage /></ProtectedRoute>} />
      <Route path="/import" element={<ProtectedRoute adminOnly><ImportServicesPage /></ProtectedRoute>} />
      <Route path="/dam" element={<ProtectedRoute fullAdminOnly><DAMPage /></ProtectedRoute>} />
      {/* Ofícios: guardado para lançar depois (lib/funcionalidades.ts). */}
      {OFICIOS_HABILITADO && <Route path="/oficios" element={<ProtectedRoute adminOnly><OficiosPage /></ProtectedRoute>} />}
      {OFICIOS_HABILITADO && <Route path="/oficios/editor/:tipo/:id" element={<ProtectedRoute adminOnly><OficioEditorPage /></ProtectedRoute>} />}
      <Route path="/associacoes" element={<ProtectedRoute adminOnly><AssociacoesPage /></ProtectedRoute>} />
      <Route path="/associacoes/:id" element={<ProtectedRoute adminOnly><AssociacaoPage /></ProtectedRoute>} />
      <Route path="/patrimony" element={<ProtectedRoute adminOnly><PatrimonyPage /></ProtectedRoute>} />
      <Route path="/sefaz" element={<ProtectedRoute adminOnly><SEFAZPage /></ProtectedRoute>} />
      <Route path="/audit" element={<ProtectedRoute adminOnly><AuditPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute assistenteOk motoristaOk><SettingsPage /></ProtectedRoute>} />
      {/* Minhas viagens: qualquer pessoa ligada a um condutor (motorista, operador ou equipe interna) */}
      <Route path="/minhas-viagens" element={<ProtectedRoute assistenteOk motoristaOk><MinhasViagensPage /></ProtectedRoute>} />

      {/* Associação (presidente/colaborador) */}
      <Route path="/caderno" element={<ProtectedRoute associacaoOnly><CadernoPage /></ProtectedRoute>} />

      {/* Operator Route */}
      <Route path="/operator" element={<ProtectedRoute operatorOnly><OperatorPage /></ProtectedRoute>} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          <Toaster />
          <Sonner />
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
