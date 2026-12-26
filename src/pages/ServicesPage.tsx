import { useState, useEffect, useMemo, useRef } from 'react';
import logoTransparent from '@/assets/logo-transparent.png';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/PageHeader';
import { DataTable } from '@/components/DataTable';
import { StatusMenu } from '@/components/StatusMenu';
import { SearchInput } from '@/components/SearchInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ServiceForm } from '@/components/forms/ServiceForm';
import { DEMAND_CATEGORIES } from '@/components/forms/DemandTypeForm';
import { ComunicadoDamDialog, type ComunicadoSource } from '@/components/ComunicadoDamDialog';
import { getUserColorClass } from '@/lib/userColors';
import { soOQueMudou } from '@/lib/edicaoAtendimento';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CancelamentoRestituicaoDialog, type CancelamentoAlvo } from '@/components/CancelamentoRestituicaoDialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { damAtrasada, damEmRevisao, jaPagou, pagoNoPosto, postoEmRevisao, temPosto } from '@/lib/damUtils';
import { alvoDoCancelamento as alvoDaDevolucao, itemDoAtendimento } from '@/lib/dams';
import { JanelaPagamento, type PedidoDePagamento } from '@/components/dams/JanelaPagamento';
import { serviceExerciseYear } from '@/lib/analyticsUtils';
import { MESES } from '@/lib/painel';
import { buscarTodosDoFiltro, useAtendimento, useAtendimentosPagina, type FiltrosAtendimentos } from '@/hooks/useAtendimentosPagina';
import { useProdutoresDoFormulario } from '@/hooks/useProdutoresPagina';
import {
  Plus, Pencil, Trash2, Archive, CheckCircle, Eye,
  FileDown, FileText, FileSpreadsheet, ChevronLeft, ChevronRight, X, XCircle,
  Tractor, Truck, Scissors, Shovel, Stethoscope, Layers, Package, Wrench,
  SlidersHorizontal, Users,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ReassignOperatorDialog } from '@/components/ReassignOperatorDialog';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { generateExecutiveReport } from '@/lib/executiveReportPdf';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ServiceDetailView } from '@/components/ServiceDetailView';
import {
  useDemandTypes,
  useSettlements,
  useGlebas,
  useLocations,
  useMachinery,
  useOperatorMachineryMap,
  useOperatorSettlementsMap,
  useAddOperatorSettlement,
  useOperatorGlebasMap,
  useOperatorDemandTypesMap,
  useCreateService,
  useUpdateService,
  useDeleteService,
  useResponsibleTechnicians,
  useAllProducerProperties,
} from '@/hooks/useSupabaseData';
import { PRINCIPAL_PROPERTY } from '@/components/forms/ServiceForm';
import { useOperators } from '@/hooks/useOperatorData';
import { useIndicadores } from '@/hooks/useColaboradores';
import { OperadorDesativado } from '@/components/OperadorDesativado';
import { useAuth } from '@/contexts/AuthContext';
import { AtendimentosPorEspera, type Etiqueta, type LinhaAtendimento } from '@/components/atendimentos/AtendimentosPorEspera';
import { OperadorDoAssentamento } from '@/components/atendimentos/OperadorDoAssentamento';
import { FichaRapida } from '@/components/atendimentos/FichaRapida';
import { operadoresPara, usaOperador, GRUPOS, type GrupoEspera } from '@/lib/espera';
import { escolherMaquina } from '@/lib/reatribuicao';
import { supabase } from '@/integrations/supabase/client';
import { otimizarComprovanteDam } from '@/lib/jpegSemMetadados';
import { useQueryClient } from '@tanstack/react-query';
import { SeletorFotos } from '@/components/fotos/SeletorFotos';
import { enviarFotosAtendimento } from '@/lib/fotosAtendimento';
import { toast as avisar } from '@/hooks/use-toast';

const VISUAL = 'atendimentos-visual'; // 'lista' = a tela antiga, disponível até a nova ser aprovada

// Estilo (ícone + cor) dos cards de contagem — por operation_type (patrulha) ou categoria.
const BUCKET_STYLE: Record<string, { icon: React.ElementType; cls: string }> = {
  grade:                   { icon: Tractor,     cls: 'bg-amber-500/10 text-amber-600' },
  pc:                      { icon: Shovel,      cls: 'bg-violet-500/10 text-violet-600' },
  pa_carregadeira:         { icon: Truck,       cls: 'bg-orange-500/10 text-orange-600' },
  rocadeira:               { icon: Scissors,    cls: 'bg-teal-500/10 text-teal-600' },
  assistencia_tecnica:     { icon: Stethoscope, cls: 'bg-emerald-500/10 text-emerald-600' },
  calcario:                { icon: Layers,      cls: 'bg-stone-500/10 text-stone-600' },
  logistica_insumos:       { icon: Package,     cls: 'bg-purple-500/10 text-purple-600' },
  implementos_equipamentos:{ icon: Wrench,      cls: 'bg-blue-500/10 text-blue-600' },
  _default:                { icon: Wrench,      cls: 'bg-slate-500/10 text-slate-600' },
};

// Helper: parse a Supabase date/timestamp string to a local-safe Date
function parseSupabaseDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  return new Date(raw.replace(' ', 'T'));
}

// Helper: convert YYYY-MM-DD date input value to ISO string stored as UTC noon
// (UTC noon = safe across all timezones: UTC-12 → UTC+14 all show the same calendar day)
function dateInputToIso(dateStr: string): string {
  return `${dateStr}T12:00:00.000Z`;
}

// Cadastro RETROATIVO (regularização): quando a "Data de Cadastro" escolhida é
// anterior a hoje, o atendimento passa a constar como cadastrado nessa data
// (antes ficava sempre a data atual). Hoje ou futuro: mantém o momento real.
// A auditoria continua registrando quem lançou e quando, normalmente.
function cadastroRetroativo(dateStr: string | null | undefined): string | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  return dateStr < format(new Date(), 'yyyy-MM-dd') ? dateInputToIso(dateStr) : null;
}

// Helper: extract YYYY-MM-DD from a stored ISO/timestamp for a date input
function isoToDateInput(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(' ', 'T').substring(0, 10);
}

async function uploadDamReceipt(arquivo: File, serviceId: string): Promise<string | null> {
  // JPEG: retira só metadados (sem perda, pixels idênticos); demais tipos intactos.
  const file = await otimizarComprovanteDam(arquivo);
  const ext = file.name.split('.').pop() ?? 'pdf';
  const path = `${serviceId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('dam-receipts').upload(path, file, { upsert: true });
  if (error) {
    console.error('DAM receipt upload error:', error);
    return null;
  }
  const { data } = await supabase.storage.from('dam-receipts').createSignedUrl(path, 60 * 60 * 24 * 3650);
  return data?.signedUrl ?? null;
}

// Pedido do calcário — reutiliza o bucket privado 'dam-receipts' sob o prefixo 'pedidos/'.
async function uploadLimestoneOrder(file: File, serviceId: string): Promise<string | null> {
  const ext = file.name.split('.').pop() ?? 'pdf';
  const path = `pedidos/${serviceId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('dam-receipts').upload(path, file, { upsert: true });
  if (error) {
    console.error('Limestone order upload error:', error);
    return null;
  }
  const { data } = await supabase.storage.from('dam-receipts').createSignedUrl(path, 60 * 60 * 24 * 3650);
  return data?.signedUrl ?? null;
}

// Ordem de carregamento (logística do calcário) — mesmo bucket privado, prefixo 'ordens/'.
async function uploadLoadingOrder(file: File, serviceId: string): Promise<string | null> {
  const ext = file.name.split('.').pop() ?? 'pdf';
  const path = `ordens/${serviceId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('dam-receipts').upload(path, file, { upsert: true });
  if (error) {
    console.error('Loading order upload error:', error);
    return null;
  }
  const { data } = await supabase.storage.from('dam-receipts').createSignedUrl(path, 60 * 60 * 24 * 3650);
  return data?.signedUrl ?? null;
}

interface DbService {
  id: string;
  producer_id: string;
  demand_type_id: string;
  settlement_id?: string | null;
  location_id?: string | null;
  status: string;
  scheduled_date: string;
  appointment_date?: string | null;
  completed_at?: string | null;
  cancellation_reason?: string | null;
  restituicao_status?: string | null;
  restituicao_valor?: number | null;
  restituicao_motivo?: string | null;
  restituicao_oficio?: string | null;
  restituicao_oficio_id?: string | null;
  restituicao_solicitada_em?: string | null;
  restituicao_confirmada_em?: string | null;
  purpose?: string | null;
  notes?: string | null;
  completion_notes?: string | null;
  priority: string;
  operator_id?: string | null;
  machinery_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  worked_area?: number | null;
  created_by?: string | null;
  // DAM fields
  dam_issued?: boolean | null;
  dam_paid?: boolean | null;
  dam_issued_at?: string | null;
  dam_paid_at?: string | null;
  dam_receipt_url?: string | null;
  limestone_paid?: boolean | null;
  limestone_order_url?: string | null;
  loading_order_url?: string | null;
  comunicado_emitido?: boolean | null;
  limestone_quantity?: number | null;
  input_quantity?: number | null;
  fuel_liters?: number | null;
  worked_hours?: number | null;
  distance_km?: number | null;
  fuel_consumption_per_km?: number | null;
  responsible_technician_id?: string | null;
  producers?: { name: string; phone?: string | null; location_name?: string | null; latitude?: number | null; longitude?: number | null; gleba_id?: string | null; glebas?: { name: string } | null } | null;
  demand_types?: { name: string } | null;
  settlements?: { name: string } | null;
  locations?: { name: string } | null;
  machinery?: { name: string; patrimony_number: string } | null;
  profiles?: { name: string } | null;
}

export default function ServicesPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { role, canDelete, isFullAdmin, isCoordenador, user } = useAuth();
  const isAdmin = role === 'admin';

  const { data: demandTypes = [] } = useDemandTypes();
  const { data: settlements = [] } = useSettlements();
  const { data: glebas = [] } = useGlebas();
  const { data: locations = [] } = useLocations();
  const { data: machinery = [] } = useMachinery();
  const { data: operatorMachineryMap = {} } = useOperatorMachineryMap();
  const { data: operatorSettlementsMap = {} } = useOperatorSettlementsMap();
  const { data: operatorGlebasMap = {} } = useOperatorGlebasMap();
  const { data: operatorDemandTypesMap = {} } = useOperatorDemandTypesMap();
  const { data: glebasAll = [] } = useGlebas();
  const glebaSettlementMap = useMemo(
    () => Object.fromEntries((glebasAll as any[]).map((g) => [g.id, g.settlement_id])) as Record<string, string>,
    [glebasAll],
  );
  const { data: operators = [] } = useOperators();
  const { data: responsibleTechnicians = [] } = useResponsibleTechnicians();
  const { data: indicadores = [] } = useIndicadores();
  const { data: producerProperties = [] } = useAllProducerProperties();
  // Propriedade ADICIONAL escolhida no formulário (null = principal).
  const extraPropertyOf = (propertyId?: string) =>
    propertyId && propertyId !== PRINCIPAL_PROPERTY
      ? producerProperties.find((pp) => pp.id === propertyId) ?? null
      : null;
  const createService = useCreateService();
  const updateService = useUpdateService();
  const incluirLugar = useAddOperatorSettlement();
  const deleteService = useDeleteService();

  const [search, setSearch] = useState('');
  // Status exato via URL (?status=proximo | in_progress | pending | completed | cancelled)
  // — usado pelos "Ver todos" e cards do Dashboard para abrir só aquele status.
  const statusParam = searchParams.get('status') || '';
  const [exactStatus, setExactStatus] = useState<string>(
    ['pending', 'in_progress', 'proximo', 'completed', 'cancelled'].includes(statusParam) ? statusParam : ''
  );
  // Abas: 'active' (pendente/próximo/em execução), 'archived' (finalizados) e
  // 'cancelled' (cancelados — separados para não somarem aos finalizados).
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get('tab') === 'cancelled' || statusParam === 'cancelled' ? 'cancelled'
      : searchParams.get('tab') === 'archived' || statusParam === 'completed' ? 'archived' : 'active'
  );
  // Serviço, ano, mês e quem fez também vêm pelo endereço, dos botões das Análises.
  const [demandTypeFilter, setDemandTypeFilter] = useState<string>(searchParams.get('tipo') || 'all');
  // Filtro global de exercício (ano) — padrão sempre o ano atual
  const CURRENT_YEAR = new Date().getFullYear();
  const [yearFilter, setYearFilter] = useState<string>(searchParams.get('ano') || String(CURRENT_YEAR)); // 'all' ou ano
  const [mesFilter, setMesFilter] = useState<string>(searchParams.get('mes') || '');
  // Categoria via URL (?category=calcario) — usado pelos cards da página de Análise
  const [categoryFilter, setCategoryFilter] = useState<string>(
    searchParams.get('category') || 'all'
  );
  // Lugar via URL (?assentamento=ID) — usado pelo Painel
  const [settlementFilter, setSettlementFilter] = useState<string>(searchParams.get('assentamento') || 'all');
  const [glebaFilter, setGlebaFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  // Ordenação: 'default' (preferência proximo/DAM) ou por data de cadastro
  const [sortBy, setSortBy] = useState<'default' | 'created_desc' | 'created_asc' | 'dam_paid_desc' | 'dam_paid_asc' | 'completed_desc' | 'completed_asc' | 'settlement_asc' | 'settlement_desc'>('default');
  // Ordem por finalização só existe na aba de finalizados: ao voltar para os
  // ativos, retorna à ordem padrão.
  useEffect(() => {
    if (statusFilter !== 'archived' && (sortBy === 'completed_desc' || sortBy === 'completed_asc')) setSortBy('default');
  }, [statusFilter, sortBy]);
  // Visual por espera (novo) ou a lista antiga; a escolha fica guardada neste aparelho.
  const [listaAntiga, setListaAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'lista'; } catch { return false; } });
  const trocarVisual = (antiga: boolean) => {
    try { localStorage.setItem(VISUAL, antiga ? 'lista' : 'espera'); } catch { /* sem armazenamento: vale até recarregar */ }
    setListaAntiga(antiga);
    setCurrentPage(1);
  };
  const ITEMS_PER_PAGE = listaAntiga ? 10 : 20;
  // Quem chega por um link já filtrado (Painel, Análises) vê todos os abertos daquele filtro.
  const [grupo, setGrupo] = useState<GrupoEspera>(searchParams.get('grupo') === 'todos' || statusParam || searchParams.get('category') || searchParams.get('detail') || searchParams.get('operador') ? '' : 'pagos');
  const [operatorFilter, setOperatorFilter] = useState<string>(searchParams.get('operador') || 'all');
  const [damFilter, setDamFilter] = useState<'all' | 'paid' | 'pending' | 'comunicado'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [formOpen, setFormOpen] = useState(searchParams.has('novo'));
  // Vindo da ficha do produtor (?novo&produtor=), o pedido já abre com ele escolhido.
  const [produtorInicial, setProdutorInicial] = useState(searchParams.get('produtor') ?? '');
  const [editingService, setEditingService] = useState<DbService | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState<DbService | null>(null);

  // Finalization dialog — replaces ConfirmDialog for archiving
  const [finalizeDialogOpen, setFinalizeDialogOpen] = useState(false);
  const [serviceToFinalize, setServiceToFinalize] = useState<DbService | null>(null);
  const [finalizeDate, setFinalizeDate] = useState('');
  const [fotosFinalizacao, setFotosFinalizacao] = useState<File[]>([]);

  // Cancelamento (com ofício de restituição da DAM opcional) e ofício avulso
  const [cancelAlvo, setCancelAlvo] = useState<CancelamentoAlvo | null>(null);
  const [cancelModo, setCancelModo] = useState<'cancelar' | 'oficio'>('cancelar');
  // Confirmar / desfazer a restituição
  const [restituicaoAcao, setRestituicaoAcao] = useState<{ service: DbService; acao: 'confirmar' | 'desfazer' } | null>(null);

  // Comunicado de DAM
  const [comunicadoOpen, setComunicadoOpen] = useState(false);
  const [comunicadoSource, setComunicadoSource] = useState<ComunicadoSource | null>(null);

  const [detailService, setDetailService] = useState<DbService | null>(null);
  const [lugarOpen, setLugarOpen] = useState(searchParams.has('definir'));
  const [reassignOpen, setReassignOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  // ── dados da página aberta ─────────────────────────────────────────
  // Busca: espera a digitação parar para não consultar a cada letra.
  const [busca, setBusca] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setBusca(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search]);
  const semTodos = (v: string) => (v === 'all' ? '' : v);
  const filtros: FiltrosAtendimentos = {
    aba: statusFilter,
    busca,
    ano: semTodos(yearFilter),
    // Mês de finalização só faz sentido entre os finalizados.
    mes: statusFilter === 'archived' ? mesFilter : '',
    tipo: semTodos(demandTypeFilter),
    categoria: semTodos(categoryFilter),
    status: exactStatus,
    assentamento: semTodos(settlementFilter),
    gleba: semTodos(glebaFilter),
    de: dateFrom,
    ate: dateTo,
    dam: semTodos(damFilter),
    operador: listaAntiga && operatorFilter !== searchParams.get('operador') ? '' : semTodos(operatorFilter),
    grupo: listaAntiga || statusFilter !== 'active' ? '' : grupo,
  };
  // Por espera: quem pagou há mais tempo primeiro. A fila mantém a ordem dela.
  const ordem = !listaAntiga && sortBy === 'default' && statusFilter === 'active' && grupo !== 'fila' ? 'espera' : sortBy;
  const { data: pagina, isLoading: servicesLoading, isPlaceholderData: trocandoPagina, isError: erroLista, refetch: tentarDeNovo } =
    useAtendimentosPagina(filtros, ordem, currentPage, ITEMS_PER_PAGE);
  const services = useMemo(() => (pagina?.servicos ?? []) as DbService[], [pagina]);

  // Ficha aberta (ou pedida pelo endereço ?detail=ID): vem sozinha, mesmo fora da página atual.
  const detalheDaUrl = searchParams.get('detail');
  const { data: ficha } = useAtendimento((detailOpen && detailService?.id) || detalheDaUrl);

  // O cadastro completo de produtores só é baixado para o formulário.
  const { produtores: todosProdutores, pronto: formPronto } = useProdutoresDoFormulario(formOpen, () => setFormOpen(false));
  const producers = useMemo(
    () => (formOpen && todosProdutores ? todosProdutores : [...(ficha?.produtores ?? []), ...(pagina?.produtores ?? [])]) as any[],
    [formOpen, todosProdutores, ficha, pagina],
  );
  // Mantém os detalhes abertos em dia quando o atendimento muda (ex.: confirmar
  // a restituição com a ficha aberta).
  useEffect(() => {
    setDetailService((prev) => {
      if (!prev) return prev;
      const atual = (ficha?.servicos as DbService[] | undefined)?.find(s => s.id === prev.id);
      return atual ?? prev;
    });
  }, [ficha]);

  // ?novo e ?definir abrem a janela uma vez só: recarregar a página não a abre de novo.
  useEffect(() => {
    if (searchParams.has('novo') || searchParams.has('definir')) navigate('/services', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fichaAberta = useRef<URLSearchParams | null>(null);
  // Auto-open detail sheet when ?detail=ID is in the URL (e.g. navigated from producer history).
  // M-07: também ajusta a tab para que a tabela por trás mostre o grupo correto do serviço.
  useEffect(() => {
    if (detalheDaUrl && fichaAberta.current !== searchParams) {
      const found = (ficha?.servicos as DbService[] | undefined)?.find(s => s.id === detalheDaUrl);
      if (found) {
        fichaAberta.current = searchParams; // uma vez por link: fechar a ficha não a reabre
        setDetailService(found);
        setDetailOpen(true);
        // Switch tab so the background list matches the service's status group
        setStatusFilter(
          found.status === 'cancelled' ? 'cancelled' : found.status === 'completed' ? 'archived' : 'active'
        );
        setGrupo('');
        // Alinha o filtro de ano ao exercício do serviço para a lista de fundo bater
        const y = serviceExerciseYear(found);
        if (y) setYearFilter(String(y));
      }
    }
  }, [searchParams, detalheDaUrl, ficha]);

  // Reset to page 1 when any filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, exactStatus, demandTypeFilter, categoryFilter, settlementFilter, glebaFilter, dateFrom, dateTo, sortBy, damFilter, yearFilter, mesFilter, operatorFilter, grupo]);

  // Glebas do assentamento selecionado (classificação por gleba só para
  // assentamentos que têm glebas). Ao trocar de assentamento, zera a gleba.
  const settlementGlebas = (glebas as any[]).filter(
    (g) => settlementFilter !== 'all' && g.settlement_id === settlementFilter,
  );
  useEffect(() => { setGlebaFilter('all'); }, [settlementFilter]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel('services_page_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => {
        queryClient.invalidateQueries({ queryKey: ['services'] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);

  // Anos presentes nos atendimentos (desc), sempre incluindo o ano atual
  const availableYears = useMemo(
    () => Array.from(new Set([CURRENT_YEAR, ...(pagina?.anos ?? [])])).sort((a, b) => b - a),
    [pagina, CURRENT_YEAR],
  );

  // Pagination
  const totalFiltrado = pagina?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalFiltrado / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  // ── handlers ──────────────────────────────────────────────────────────────

  // Caixinha "Passar a atender sempre" do formulário: só depois que o atendimento foi salvo.
  const incluirSePedido = (data: any) => {
    if (data.incluirAssentamento && data.operatorId && data.operatorId !== 'none') {
      incluirLugar.mutate({ operatorId: data.operatorId, settlementId: data.incluirAssentamento });
    }
  };

  const handleCreate = async (data: any) => {
    const producer = producers.find(p => p.id === data.producerId);

    // Determine completed_at on create
    let completedAt: string | null = null;
    if (isAdmin && data.completedAt) {
      completedAt = dateInputToIso(data.completedAt);
    } else if (data.status === 'completed') {
      completedAt = new Date().toISOString();
    }

    // Upload DAM receipt if provided
    let receiptUrl: string | null = null;
    if (data.damReceiptFile && data.damPaid) {
      receiptUrl = await uploadDamReceipt(data.damReceiptFile, 'new-' + Date.now());
    }

    // Upload do pedido do calcário, se anexado (só quando marcado como pago)
    let loadingOrderUrl: string | null = null;
    if (data.loadingOrderFile) {
      loadingOrderUrl = await uploadLoadingOrder(data.loadingOrderFile, 'new-' + Date.now());
      if (!loadingOrderUrl) avisar({ title: 'Ordem de carregamento não enviada', description: 'O atendimento será salvo; anexe a ordem de novo em Editar.', variant: 'destructive' });
    }
    let limestoneOrderUrl: string | null = null;
    if (data.limestoneOrderFile && data.limestonePaid) {
      limestoneOrderUrl = await uploadLimestoneOrder(data.limestoneOrderFile, 'new-' + Date.now());
    }

    const extraProp = extraPropertyOf(data.propertyId);
    createService.mutate({
      producer_id: data.producerId,
      demand_type_id: data.demandTypeId,
      status: data.status || 'pending',
      purpose: data.purpose || undefined,
      // Propriedade adicional: o local vem dela (o banco também garante o assentamento).
      settlement_id: extraProp ? extraProp.settlement_id : (producer?.settlement_id || data.settlementId),
      location_id: extraProp ? null : (producer?.location_id || data.locationId),
      ...(extraProp ? { property_id: extraProp.id } : {}),
      scheduled_date: data.scheduledDate,
      ...(cadastroRetroativo(data.scheduledDate) ? { created_at: cadastroRetroativo(data.scheduledDate) } : {}),
      ...(data.appointmentDate ? { appointment_date: data.appointmentDate } : {}),
      ...(completedAt ? { completed_at: completedAt } : {}),
      notes: data.notes,
      priority: data.priority || 'medium',
      worked_area: data.workedArea || null,
      operator_id: data.operatorId && data.operatorId !== 'none' ? data.operatorId : null,
      machinery_id: data.machineryId && data.machineryId !== 'none' ? data.machineryId : null,
      dam_issued: data.damIssued ?? false,
      dam_paid: data.damPaid ?? false,
      ...(data.damIssued && data.damIssuedAt ? { dam_issued_at: data.damIssuedAt } : {}),
      ...(data.damPaid && data.damPaidAt ? { dam_paid_at: data.damPaidAt } : {}),
      ...(receiptUrl ? { dam_receipt_url: receiptUrl } : {}),
      limestone_paid: data.limestonePaid ?? false,
      ...(limestoneOrderUrl ? { limestone_order_url: limestoneOrderUrl } : {}),
      ...(loadingOrderUrl ? { loading_order_url: loadingOrderUrl } : {}),
      ...(data.limestoneQuantity ? { limestone_quantity: data.limestoneQuantity } : {}),
      ...(data.inputQuantity ? { input_quantity: data.inputQuantity } : {}),
      fuel_liters: data.fuelLiters || null,
      worked_hours: data.workedHours || null,
      distance_km: data.distanceKm || null,
      fuel_consumption_per_km: data.fuelConsumptionPerKm || null,
      responsible_technician_id: data.responsibleTechnicianId && data.responsibleTechnicianId !== 'none' ? data.responsibleTechnicianId : null,
      ...(data.indicadoPor && data.indicadoPor !== 'none' ? { indicado_por: data.indicadoPor } : {}),
    }, { onSuccess: () => incluirSePedido(data) });
    setFormOpen(false);
  };

  // Devolve false quando o banco não gravou: a janela continua aberta com o que foi digitado.
  const handleEdit = async (data: any): Promise<boolean> => {
    if (!editingService) return false;
    const producer = producers.find(p => p.id === data.producerId);

    // Invariante: completed_at só existe quando status === 'completed'.
    // Em qualquer outro status (pendente, em execução, próximo) é limpo,
    // evitando que a data de finalização persista ao reabrir o atendimento.
    let completedAt: string | null = null;
    if (data.status === 'completed') {
      if (isAdmin && data.completedAt) {
        completedAt = dateInputToIso(data.completedAt);          // admin define data custom
      } else {
        completedAt = editingService.completed_at ?? new Date().toISOString(); // mantém ou marca agora
      }
    }

    // Upload DAM receipt if provided
    let receiptUrl: string | null = editingService.dam_receipt_url ?? null;
    if (data.damReceiptFile && data.damPaid) {
      const uploaded = await uploadDamReceipt(data.damReceiptFile, editingService.id);
      if (uploaded) receiptUrl = uploaded;
    }

    // Upload do pedido do calcário, se anexado — preserva o existente
    let limestoneOrderUrl: string | null = editingService.limestone_order_url ?? null;
    // Ordem de carregamento: só muda quando um novo arquivo é escolhido.
    let loadingOrderUrl: string | null = editingService.loading_order_url ?? null;
    if (data.loadingOrderFile) {
      const uploaded = await uploadLoadingOrder(data.loadingOrderFile, editingService.id);
      if (uploaded) loadingOrderUrl = uploaded;
      else avisar({ title: 'Ordem de carregamento não enviada', description: 'As demais alterações serão salvas; tente anexar de novo.', variant: 'destructive' });
    }
    if (data.limestoneOrderFile && data.limestonePaid) {
      const uploaded = await uploadLimestoneOrder(data.limestoneOrderFile, editingService.id);
      if (uploaded) limestoneOrderUrl = uploaded;
    }

    const extraProp = extraPropertyOf(data.propertyId);
    const antes = editingService as unknown as Record<string, unknown>;
    const mudou = soOQueMudou(antes, {
      producer_id: data.producerId,
      demand_type_id: data.demandTypeId,
      settlement_id: extraProp ? extraProp.settlement_id : (producer?.settlement_id || editingService.settlement_id),
      location_id: extraProp ? null : (producer?.location_id || editingService.location_id),
      // Só toca na coluna se há propriedade adicional agora ou antes (volta à principal = null).
      ...((extraProp || (editingService as any).property_id) ? { property_id: extraProp ? extraProp.id : null } : {}),
      scheduled_date: data.scheduledDate,
      // Data de cadastro alterada para uma data passada → o cadastro acompanha.
      ...(data.scheduledDate !== editingService.scheduled_date?.substring(0, 10) && cadastroRetroativo(data.scheduledDate)
        ? { created_at: cadastroRetroativo(data.scheduledDate) } : {}),
      ...(data.appointmentDate ? { appointment_date: data.appointmentDate } : {}),
      purpose: data.purpose || null,
      notes: data.notes || null,
      status: data.status,
      priority: data.priority || editingService.priority,
      worked_area: data.workedArea || null,
      operator_id: data.operatorId && data.operatorId !== 'none' ? data.operatorId : null,
      machinery_id: data.machineryId && data.machineryId !== 'none' ? data.machineryId : null,
      completed_at: completedAt,
      dam_issued: data.damIssued ?? false,
      dam_paid: data.damPaid ?? false,
      dam_issued_at: (data.damIssued && data.damIssuedAt) ? data.damIssuedAt : null,
      dam_paid_at: (data.damPaid && data.damPaidAt) ? data.damPaidAt : null,
      dam_receipt_url: receiptUrl,
      // Coordenador desmarcou o pagamento que tinha informado: sai da revisão.
      ...(isCoordenador && !data.damPaid && damEmRevisao(editingService as any) ? { dam_revisao_em: null, dam_receipt_url: null } : {}),
      limestone_paid: data.limestonePaid ?? false,
      limestone_order_url: limestoneOrderUrl,
      ...(loadingOrderUrl ? { loading_order_url: loadingOrderUrl } : {}),
      limestone_quantity: data.limestoneQuantity || null,
      input_quantity: data.inputQuantity || null,
      fuel_liters: data.fuelLiters || null,
      worked_hours: data.workedHours || null,
      distance_km: data.distanceKm || null,
      fuel_consumption_per_km: data.fuelConsumptionPerKm || null,
      responsible_technician_id: data.responsibleTechnicianId && data.responsibleTechnicianId !== 'none' ? data.responsibleTechnicianId : null,
      ...((data.indicadoPor && data.indicadoPor !== 'none' ? data.indicadoPor : null) !== ((editingService as any).indicado_por ?? null)
        ? { indicado_por: data.indicadoPor && data.indicadoPor !== 'none' ? data.indicadoPor : null } : {}),
    });
    if (Object.keys(mudou).length) {
      try { await updateService.mutateAsync({ id: editingService.id, antes, ...mudou }); } catch { return false; /* aviso já exibido */ }
    }
    incluirSePedido(data);
    setEditingService(null);
    setFormOpen(false);
    return true;
  };

  const handleDelete = () => {
    if (serviceToDelete) {
      deleteService.mutate(serviceToDelete.id);
      setServiceToDelete(null);
      setDeleteDialogOpen(false);
    }
  };

  const openFinalizeDialog = (service: DbService) => {
    setDetailOpen(false);
    setServiceToFinalize(service);
    setFinalizeDate(format(new Date(), 'yyyy-MM-dd'));
    setFotosFinalizacao([]);
    setFinalizeDialogOpen(true);
  };

  const handleFinalize = () => {
    if (!serviceToFinalize) return;
    const completedAt = finalizeDate
      ? dateInputToIso(finalizeDate)
      : new Date().toISOString();
    updateService.mutate({
      id: serviceToFinalize.id,
      status: 'completed',
      completed_at: completedAt,
    });
    // Fotos escolhidas na finalização (equipe interna) — enviadas depois;
    // se falharem, a finalização continua valendo e dá para adicionar depois.
    if (fotosFinalizacao.length) {
      const id = serviceToFinalize.id;
      enviarFotosAtendimento(id, fotosFinalizacao)
        .then((n) => { avisar({ title: `${n} foto(s) adicionada(s) ao atendimento` }); queryClient.invalidateQueries({ queryKey: ['service_photos', id] }); })
        .catch((e) => avisar({ title: 'Atendimento finalizado, mas as fotos não foram enviadas', description: `${e?.message || e}. Adicione depois em "Editar fotos".`, variant: 'destructive' }));
    }
    setFotosFinalizacao([]);
    setServiceToFinalize(null);
    setFinalizeDialogOpen(false);
  };

  // Dados do atendimento para o cancelamento / ofício de restituição.
  const alvoDoCancelamento = (service: DbService): CancelamentoAlvo =>
    alvoDaDevolucao(service, producers.find(p => p.id === service.producer_id), (demandTypes.find(d => d.id === service.demand_type_id) as any)?.category);

  const [pagamento, setPagamento] = useState<PedidoDePagamento | null>(null);

  const openCancelDialog = (service: DbService) => {
    setDetailOpen(false);
    setCancelModo('cancelar');
    setCancelAlvo(alvoDoCancelamento(service));
  };

  const openOficioRestituicao = (service: DbService) => {
    setDetailOpen(false);
    setCancelModo('oficio');
    setCancelAlvo(alvoDoCancelamento(service));
  };

  const handleRestituicao = async () => {
    if (!restituicaoAcao) return;
    const { service, acao } = restituicaoAcao;
    setRestituicaoAcao(null);
    try {
      await updateService.mutateAsync(acao === 'confirmar'
        ? { id: service.id, restituicao_status: 'confirmada', restituicao_confirmada_em: new Date().toISOString(), restituicao_confirmada_por: user?.id ?? null }
        : { id: service.id, restituicao_status: 'pendente' });
    } catch { /* aviso já exibido */ }
  };

  const openComunicado = (service: DbService) => {
    const producer = producers.find(p => p.id === service.producer_id);
    const dt = demandTypes.find(d => d.id === service.demand_type_id);
    setComunicadoSource({
      nome: producer?.name || service.producers?.name || '',
      cpf: producer?.cpf || '',
      tipo: dt?.name || service.demand_types?.name || '',
      horas: Number(service.worked_hours) || 0,
      litros: Number(service.fuel_liters) || 0,
      serviceId: service.id,
      damIssuedAt: service.dam_issued_at ?? null,
    });
    setComunicadoOpen(true);
  };

  const openEditForm = (service: DbService) => {
    setDetailOpen(false);
    setEditingService({ ...service }); // cópia nova: reabrir sempre começa do que está gravado
    setFormOpen(true);
  };

  const openDeleteDialog = (service: DbService) => {
    setDetailOpen(false);
    setServiceToDelete(service);
    setDeleteDialogOpen(true);
  };

  const openDetail = (service: DbService) => {
    setDetailService(service);
    setDetailOpen(true);
  };

  // Mudança rápida de status pelo badge (sem abrir detalhes).
  // Usada apenas para pendente/em execução/próximo — finalizar e cancelar têm
  // fluxos próprios (data e motivo). Mantém a invariante de completed_at nulo.
  const quickChangeStatus = (service: DbService, newStatus: string) => {
    if (newStatus === service.status) return;
    updateService.mutate({
      id: service.id,
      status: newStatus,
      completed_at: null,
      cancellation_reason: null,
    });
  };

  // ── mappers ───────────────────────────────────────────────────────────────

  const mapServiceForForm = (s: DbService | null) => {
    if (!s) return null;
    return {
      id: s.id,
      producerId: s.producer_id,
      propertyId: (s as any).property_id || null,
      demandTypeId: s.demand_type_id,
      settlementId: s.settlement_id || '',
      locationId: s.location_id || '',
      status: s.status as 'pending' | 'in_progress' | 'completed' | 'proximo' | 'cancelled',
      scheduledDate: new Date(s.scheduled_date + 'T12:00:00'),
      appointmentDate: isoToDateInput(s.appointment_date),
      completedAt: isoToDateInput(s.completed_at),
      purpose: s.purpose || undefined,
      notes: s.notes || undefined,
      priority: (s.priority || 'medium') as 'low' | 'medium' | 'high',
      workedArea: s.worked_area || 0,
      operatorId: s.operator_id || '',
      machineryId: s.machinery_id || '',
      createdAt: new Date(s.created_at || Date.now()),
      updatedAt: new Date(s.updated_at || Date.now()),
      damIssued: s.dam_issued ?? false,
      damPaid: s.dam_paid ?? false,
      damIssuedAt: s.dam_issued_at || '',
      limestoneQuantity: s.limestone_quantity || 0,
      inputQuantity: s.input_quantity || 0,
      fuelLiters: s.fuel_liters || 0,
      workedHours: s.worked_hours || 0,
      distanceKm: s.distance_km || 0,
      fuelConsumptionPerKm: s.fuel_consumption_per_km || 0,
      damPaidAt: s.dam_paid_at || '',
      damEmRevisao: damEmRevisao(s as any),
      damRevisaoPagoEm: (s as any).dam_revisao_pago_em || '',
      limestonePaid: s.limestone_paid ?? false,
      limestoneOrderUrl: s.limestone_order_url || '',
      loadingOrderUrl: s.loading_order_url || '',
      responsibleTechnicianId: s.responsible_technician_id || '',
      indicadoPor: (s as any).indicado_por || '',
    };
  };

  // Só muda ao abrir outra edição. Se mudasse a cada atualização da página, o que foi digitado sumiria.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const servicoNoFormulario = useMemo(() => mapServiceForForm(editingService), [editingService]);

  const mappedProducers = producers.map((p: any) => ({
    id: p.id,
    name: p.name,
    cpf: p.cpf,
    phone: p.phone || '',
    settlementId: p.settlement_id || '',
    glebaId: p.gleba_id || null,
    locationId: p.location_id || '',
    locationName: p.location_name || '',
    demandTypeIds: p.producer_demands?.map((d: { demand_type_id: string }) => d.demand_type_id) || [],
    createdAt: new Date(p.created_at || Date.now()),
  }));

  const mappedSettlements = settlements.map(s => ({
    id: s.id,
    name: s.name,
    createdAt: new Date(s.created_at || Date.now()),
  }));

  const mappedLocations = locations.map(l => ({
    id: l.id,
    name: l.name,
    settlementId: l.settlement_id,
    createdAt: new Date(l.created_at || Date.now()),
  }));

  const mappedDemandTypes = demandTypes.map(d => ({
    id: d.id,
    name: d.name,
    description: d.description || undefined,
    isActive: d.is_active ?? true,
    createdAt: new Date(d.created_at || Date.now()),
    category: (d as any).category || null,
    chargesFuelByDistance: (d as any).charges_fuel_by_distance ?? false,
  }));

  // ── columns ───────────────────────────────────────────────────────────────

  // Regra única dos 30 dias, em damUtils.
  const isDamOverdue = (s: DbService): boolean => damAtrasada(s as any);

  const columns = [
    {
      key: 'producer',
      header: 'Produtor',
      render: (s: DbService) => {
        const producer = producers.find(p => p.id === s.producer_id);
        const overdue = isDamOverdue(s);
        return (
          <div className="flex flex-col gap-0.5">
            <span className="font-medium">{producer?.name || s.producers?.name || 'N/A'}</span>
            {s.dam_paid ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-success bg-success/10 rounded px-1.5 py-0.5 w-fit">
                DAM paga
              </span>
            ) : temPosto(s as any) ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-success bg-success/10 rounded px-1.5 py-0.5 w-fit">
                {postoEmRevisao(s as any) ? 'Posto, falta confirmar' : 'Pago no posto'}
              </span>
            ) : damEmRevisao(s as any) ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/15 rounded px-1.5 py-0.5 w-fit">
                DAM em revisão
              </span>
            ) : overdue ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-destructive bg-destructive/10 rounded px-1.5 py-0.5 w-fit">
                ⚠ DAM em atraso
              </span>
            ) : s.dam_issued ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-warning bg-warning/10 rounded px-1.5 py-0.5 w-fit">
                DAM pendente
              </span>
            ) : s.comunicado_emitido ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-blue-700 bg-blue-500/10 rounded px-1.5 py-0.5 w-fit">
                Comunicado emitido
              </span>
            ) : null}
            {!isCoordenador && s.restituicao_status === 'pendente' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 rounded px-1.5 py-0.5 w-fit">
                Restituição pendente
              </span>
            )}
            {!isCoordenador && s.restituicao_status === 'confirmada' && (
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted rounded px-1.5 py-0.5 w-fit">
                DAM restituída
              </span>
            )}
            {/* Logística de calcário: pedido do calcário pago (além da DAM) */}
            {(demandTypes.find(d => d.id === s.demand_type_id) as any)?.category === 'calcario' && s.status !== 'cancelled' && (
              s.limestone_paid ? (
                <span className="inline-flex items-center gap-1 text-[10px] text-success bg-success/10 rounded px-1.5 py-0.5 w-fit">
                  Calcário pago
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-400 bg-amber-500/10 rounded px-1.5 py-0.5 w-fit">
                  Calcário não pago
                </span>
              )
            )}
          </div>
        );
      },
    },
    {
      key: 'demandType',
      header: 'Tipo',
      className: 'hidden md:table-cell',
      render: (s: DbService) => {
        const dt = demandTypes.find(d => d.id === s.demand_type_id);
        return <span className="text-sm">{dt?.name || s.demand_types?.name || 'N/A'}</span>;
      },
    },
    {
      key: 'settlement',
      header: 'Assentamento',
      className: 'hidden lg:table-cell',
      render: (s: DbService) => {
        const st = settlements.find(set => set.id === s.settlement_id);
        const gleba = (s.producers as any)?.glebas?.name;
        return (
          <span className="text-sm">
            {st?.name || s.settlements?.name || 'N/A'}
            {gleba && <span className="text-xs text-primary"> · {gleba}</span>}
          </span>
        );
      },
    },
    {
      key: 'operador',
      header: 'Operador',
      className: 'hidden lg:table-cell',
      render: (s: DbService) => {
        const nome = (s as any).operador?.name as string | undefined;
        return nome
          ? (
            <div className="flex flex-col gap-1">
              <span className={`text-sm font-medium ${getUserColorClass(nome)}`}>{nome}</span>
              <OperadorDesativado operatorId={s.operator_id} status={s.status} />
            </div>
          )
          : <span className="text-sm text-muted-foreground">—</span>;
      },
    },
    {
      key: 'dates',
      header: 'Datas',
      render: (s: DbService) => {
        const createdAt = parseSupabaseDate(s.created_at);
        const completedAt = parseSupabaseDate(s.completed_at);
        const registeredBy = (s as any).profiles?.name;
        return (
          <div className="flex flex-col gap-0.5 items-start">
            {/* No celular a coluna Operador não aparece: o aviso vem junto da situação. */}
            <OperadorDesativado operatorId={s.operator_id} status={s.status} className="lg:hidden" />
            <StatusMenu
              status={s.status}
              onChange={(st) => quickChangeStatus(s, st)}
              onFinalize={() => openFinalizeDialog(s)}
              onCancel={() => openCancelDialog(s)}
            />
            {createdAt && (
              <span className="text-xs text-muted-foreground">
                Cadastro: {format(createdAt, 'dd/MM/yy', { locale: ptBR })}
              </span>
            )}
            {completedAt && (
              <span className="text-xs text-green-600 font-medium">
                Finalizado: {format(completedAt, 'dd/MM/yy', { locale: ptBR })}
              </span>
            )}
            {registeredBy && (
              <span className={`text-xs font-medium truncate max-w-[110px] ${getUserColorClass(registeredBy)}`} title={registeredBy}>
                por {registeredBy}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      render: (s: DbService) => (
        <Button variant="ghost" size="icon" onClick={() => openDetail(s)}>
          <Eye className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  // Filtro por operador: primeiro os casos parados, depois os ativos e os desativados.
  const grupoAntesDaBusca = useRef<GrupoEspera | null>(null);
  const grupoAntesDoServico = useRef<GrupoEspera>('');
  const opcoesOperador = useMemo(() => {
    const porNome = [...(operators as any[])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return [
      { valor: 'all', nome: 'Todos' }, { valor: 'sem', nome: 'Sem operador' }, { valor: 'desativado', nome: 'Operador desativado' },
      ...porNome.filter((o) => o.is_active).map((o) => ({ valor: o.id as string, nome: o.name as string })),
      ...porNome.filter((o) => !o.is_active).map((o) => ({ valor: o.id as string, nome: `${o.name} (desativado)` })),
      // Quem fez a visita técnica só aparece aqui quando o filtro veio das Análises.
      ...(operatorFilter === 'ninguem' ? [{ valor: 'ninguem', nome: 'Sem operador anotado' }] : []),
      ...(responsibleTechnicians as any[]).filter((t) => t.id === operatorFilter).map((t) => ({ valor: t.id as string, nome: t.name as string })),
    ];
  }, [operators, responsibleTechnicians, operatorFilter]);

  // ── counts ────────────────────────────────────────────────────────────────

  // Contagens das abas respeitam o filtro global de ano (mas não o de status/tab)
  const { active: activeCount, archived: archivedCount, cancelled: cancelledCount } =
    pagina?.abas ?? { active: 0, archived: 0, cancelled: 0 };

  // Base para os cards de contagem — respeita a aba (Ativos/Arquivados) e TODOS os
  // filtros da página, EXCETO os de tipo e categoria (assim os cards mostram sempre
  // a distribuição completa e permitem clicar para filtrar). Exclui "Entregas".
  const catOfType = useMemo(
    () => new Map(demandTypes.map(d => [d.id, (d as any).category as string | undefined])),
    [demandTypes],
  );
  const porTipo = useMemo(() => pagina?.por_tipo ?? {}, [pagina]);

  // Cards: subdivide Patrulha Mecanizada por tipo de operação (Grade, PC, Pá
  // Carregadeira, Roçadeira, …) e mantém as demais categorias como um card cada.
  const OP_ORDER = ['grade', 'pc', 'pa_carregadeira', 'rocadeira'];
  const categoryBuckets = useMemo(() => {
    const patrulha = demandTypes
      .filter(d => (d as any).category === 'patrulha_mecanizada')
      .map(d => ({
        key: `dt:${d.id}`,
        label: d.name,
        styleKey: (d as any).operation_type || '_default',
        count: porTipo[d.id] ?? 0,
        isType: true as const,
        id: d.id,
      }))
      .sort((a, b) => {
        const ia = OP_ORDER.indexOf(a.styleKey), ib = OP_ORDER.indexOf(b.styleKey);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.label.localeCompare(b.label, 'pt-BR');
      });
    const others = DEMAND_CATEGORIES
      .filter(c => c.value !== 'entregas' && c.value !== 'patrulha_mecanizada')
      .map(c => ({
        key: `cat:${c.value}`,
        label: c.label,
        styleKey: c.value,
        count: demandTypes.reduce((n, d) => n + ((d as any).category === c.value ? porTipo[d.id] ?? 0 : 0), 0),
        isType: false as const,
        value: c.value,
      }));
    return [...patrulha, ...others];
  }, [demandTypes, porTipo]);

  // ── detail view data ──────────────────────────────────────────────────────

  const detailProducerFull = detailService ? producers.find(p => p.id === detailService.producer_id) : null;
  const detailDemandType = detailService ? demandTypes.find(d => d.id === detailService.demand_type_id) : null;
  const detailSettlement = detailService ? settlements.find(s => s.id === detailService.settlement_id) : null;
  const detailLocation = detailService ? locations.find(l => l.id === detailService.location_id) : null;
  // Atendimento de propriedade ADICIONAL: local, coordenadas e gleba vêm da
  // propriedade (já sobrepostos em detailService.producers), não do cadastro.
  const detailProperty = (detailService as any)?.property as { name: string | null } | null | undefined;
  const detailGleba = detailService
    ? (detailProperty
        ? ((detailService.producers as any)?.glebas?.name || null)
        : ((detailProducerFull as any)?.glebas?.name || (detailService.producers as any)?.glebas?.name || null))
    : null;

  // ── export ────────────────────────────────────────────────────────────────

  // Os relatórios levam TODOS os atendimentos do filtro atual, não só a página aberta.
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const comTodosDoFiltro = async (gerar: (servicos: DbService[], produtores: any[]) => void) => {
    setGerandoPdf(true);
    try {
      const { servicos, produtores } = await buscarTodosDoFiltro({ ...filtros, busca: search }, ordem);
      gerar(servicos, produtores);
    } catch {
      avisar({ title: 'Relatório não gerado', description: 'Não foi possível buscar os atendimentos. Confira a internet e tente de novo.', variant: 'destructive' });
    } finally {
      setGerandoPdf(false);
    }
  };

  const handleExportPDF = () => comTodosDoFiltro((todos, produtores) => {
    const produtorPorId = new Map(produtores.map((p) => [p.id, p]));
    const img = new Image();
    img.onload = () => {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();

      // Logo no canto superior esquerdo
      const logoW = 52;
      const logoH = logoW * (img.naturalHeight / img.naturalWidth);
      doc.addImage(img, 'PNG', 14, 6, logoW, logoH);

      // Título e subtítulo centralizados verticalmente com a logo
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(45, 90, 39); // verde escuro da logo
      doc.text('Relatório de Atendimentos', pageWidth / 2, 16, { align: 'center' });
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100);
      const tabLabel = statusFilter === 'active' ? 'Ativos' : statusFilter === 'cancelled' ? 'Cancelados' : 'Finalizados';
      doc.text(
        `${tabLabel} · Gerado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
        pageWidth / 2, 23, { align: 'center' }
      );

      // Linha separadora
      doc.setDrawColor(200);
      const headerH = Math.max(logoH + 10, 32);
      doc.line(14, headerH, pageWidth - 14, headerH);
      doc.setTextColor(0);

      const statusLabel = (s: string) =>
        s === 'pending' ? 'Pendente'
        : s === 'in_progress' ? 'Em Execução'
        : s === 'proximo' ? 'Próximo'
        : s === 'cancelled' ? 'Cancelado'
        : 'Finalizado';
      const horasLabel = (s: DbService) => {
        const h = Number(s.worked_hours) || 0;
        return h > 0 ? `${h.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h` : '-';
      };
      const isActive = statusFilter === 'active';

      const rows = todos.map((s: DbService) => {
        const producer = produtorPorId.get(s.producer_id);
        const dt = demandTypes.find(d => d.id === s.demand_type_id);
        const st = settlements.find(set => set.id === s.settlement_id);
        const createdAt = parseSupabaseDate(s.created_at);
        const completedAt = parseSupabaseDate(s.completed_at);
        const base = [
          producer?.name || s.producers?.name || 'N/A',
          dt?.name || s.demand_types?.name || 'N/A',
          st?.name || s.settlements?.name || 'N/A',
          (s.producers as any)?.glebas?.name || '-',
          createdAt ? format(createdAt, 'dd/MM/yyyy', { locale: ptBR }) : '-',
        ];
        // Ativos: sem "Finalização" e sem "Cadastrado por"; com "Horas".
        if (isActive) {
          return [...base, horasLabel(s), statusLabel(s.status)];
        }
        // Arquivados: mantém finalização + cadastrado por; agora também com horas.
        return [
          ...base,
          completedAt ? format(completedAt, 'dd/MM/yyyy', { locale: ptBR }) : '-',
          horasLabel(s),
          statusLabel(s.status),
          (s as any).profiles?.name || '-',
        ];
      });

      const head = isActive
        ? [['Produtor', 'Demanda', 'Assentamento', 'Gleba', 'Cadastro', 'Horas', 'Status']]
        : [['Produtor', 'Demanda', 'Assentamento', 'Gleba', 'Cadastro', 'Finalização', 'Horas', 'Status', 'Cadastrado por']];

      autoTable(doc, {
        startY: headerH + 4,
        head,
        body: rows,
        styles: { fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [45, 90, 39], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [245, 250, 245] },
        margin: { left: 14, right: 14 },
      });

      doc.save(`atendimentos-${statusFilter}-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };
    img.src = logoTransparent;
  });

  // Relatório executivo (mesmo design da página de Análise) respeitando os
  // filtros atuais de tipo/assentamento. Considera apenas atendimentos finalizados.
  const handleExportExecutive = () => comTodosDoFiltro((todos, produtores) => {
    const demandTypeId = demandTypeFilter !== 'all' ? demandTypeFilter : 'all';
    const category = demandTypeFilter !== 'all'
      ? (catOfType.get(demandTypeFilter) || 'all')
      : categoryFilter;
    // Gleba e período (quando filtrados) entram no subtítulo do relatório.
    const glebaName = glebaFilter !== 'all'
      ? ((glebas as any[]).find((g) => g.id === glebaFilter)?.name as string | undefined)
      : undefined;
    const datas = (dateFrom || dateTo)
      ? `${dateFrom ? dateFrom.split('-').reverse().join('/') : '…'} a ${dateTo ? dateTo.split('-').reverse().join('/') : '…'}`
      : undefined;
    const nomeGrupo = filtros.grupo && GRUPOS.find((g) => g.id === filtros.grupo)?.nome;
    const nomeOperador = filtros.operador && opcoesOperador.find((o) => o.valor === filtros.operador)?.nome;
    const periodo = [filtros.mes && `Finalizados em ${MESES[Number(filtros.mes) - 1]}`, datas, nomeGrupo, nomeOperador && `Operador: ${nomeOperador}`].filter(Boolean).join(' · ') || undefined;
    generateExecutiveReport({
      // Passa a MESMA lista já filtrada da tela — o resumo respeita exatamente
      // todos os filtros ativos (tipo, assentamento, gleba, período, DAM, busca).
      services: todos as any[],
      deliveries: [],
      producers: produtores,
      demandTypes: demandTypes as any[],
      settlements: settlements as any[],
      category,
      settlementId: settlementFilter,
      demandTypeId,
      glebaName,
      periodo,
      servicesOnly: true,
      includeDamRevenue: isFullAdmin,
      // Segue a aba atual: Ativos, Finalizados ou Cancelados.
      scope: statusFilter === 'archived' ? 'completed' : statusFilter === 'cancelled' ? 'cancelled' : 'active',
    });
  });

  // ── visual por espera ──────────────────────────────────────────────────

  const nomeDoProdutor = (s: DbService) => producers.find((p) => p.id === s.producer_id)?.name || s.producers?.name || 'Sem nome';
  const categoriaDe = (s: DbService) => catOfType.get(s.demand_type_id);
  const operadorAtivo = (s: DbService) => !!s.operator_id && (operators as any[]).some((o) => o.id === s.operator_id && o.is_active);
  const lugarDe = (s: DbService) => [settlements.find((a) => a.id === s.settlement_id)?.name || s.settlements?.name, (s.producers as any)?.glebas?.name].filter(Boolean).join(', ') || 'Lugar não informado';
  const etiquetasDe = (s: DbService): Etiqueta[] => {
    const aberto = s.status !== 'completed' && s.status !== 'cancelled';
    const e: Etiqueta[] = [];
    if (s.status === 'in_progress') e.push({ texto: 'Em execução', tom: 'execucao' });
    if (s.status === 'proximo') e.push({ texto: 'Próximo', tom: 'proximo' });
    if (!s.dam_paid && damEmRevisao(s as any)) e.push({ texto: 'DAM em revisão', tom: 'alerta' });
    else if (!s.dam_paid && postoEmRevisao(s as any)) e.push({ texto: 'Posto, falta confirmar', tom: 'alerta' });
    else if (!s.dam_paid && pagoNoPosto(s as any)) e.push({ texto: 'Pago no posto', tom: 'bom' });
    else if (isDamOverdue(s)) e.push({ texto: 'DAM em atraso', tom: 'erro' });
    else if (!s.dam_paid && s.dam_issued) e.push({ texto: 'DAM pendente', tom: 'alerta' });
    else if (!s.dam_paid && s.comunicado_emitido) e.push({ texto: 'Comunicado emitido', tom: 'neutro' });
    else if (s.dam_paid && (!aberto || grupo !== 'pagos')) e.push({ texto: 'DAM paga', tom: 'bom' });
    if (!isCoordenador && s.restituicao_status === 'pendente') e.push({ texto: 'Restituição pendente', tom: 'alerta' });
    if (!isCoordenador && s.restituicao_status === 'confirmada') e.push({ texto: 'DAM restituída', tom: 'neutro' });
    if (categoriaDe(s) === 'calcario' && s.status !== 'cancelled') e.push(s.limestone_paid ? { texto: 'Calcário pago', tom: 'bom' } : { texto: 'Calcário não pago', tom: 'alerta' });
    if (aberto && usaOperador(categoriaDe(s))) {
      if (!s.operator_id) e.push({ texto: 'Sem operador', tom: 'alerta' });
      else if ((operators as any[]).length && !operadorAtivo(s)) e.push({ texto: 'Operador desativado', tom: 'alerta' });
    }
    return e;
  };
  const linhas: LinhaAtendimento[] = listaAntiga ? [] : services.map((s) => ({
    servico: s,
    nome: nomeDoProdutor(s),
    resumo: [s.demand_types?.name, Number(s.worked_hours) > 0 && `${Number(s.worked_hours).toLocaleString('pt-BR')} h`, lugarDe(s)].filter(Boolean).join(' · '),
    operador: operadorAtivo(s) || s.status === 'completed' ? (s as any).operador?.name : undefined,
    etiquetas: etiquetasDe(s),
  }));

  const mudar = (gravar: (v: string) => void) => (v: string) => { gravar(v); setCurrentPage(1); };
  const camposFiltro = [
    { id: 'operador', nome: 'Operador', valor: operatorFilter, padrao: 'all', opcoes: opcoesOperador, mudar: mudar(setOperatorFilter) },
    { id: 'tipo', nome: 'Serviço', valor: demandTypeFilter, padrao: 'all', mudar: mudar(setDemandTypeFilter),
      opcoes: [{ valor: 'all', nome: 'Todos' }, ...demandTypes.filter((d) => (d as any).category !== 'entregas').map((d) => ({ valor: d.id, nome: `${d.name} (${porTipo[d.id] ?? 0})` }))] },
    { id: 'assentamento', nome: 'Assentamento', valor: settlementFilter, padrao: 'all', mudar: mudar(setSettlementFilter),
      opcoes: [{ valor: 'all', nome: 'Todos' }, ...settlements.map((s) => ({ valor: s.id, nome: s.name }))] },
    ...(settlementGlebas.length ? [{ id: 'gleba', nome: 'Gleba', valor: glebaFilter, padrao: 'all', mudar: mudar(setGlebaFilter),
      opcoes: [{ valor: 'all', nome: 'Todas' }, ...settlementGlebas.map((g) => ({ valor: g.id, nome: g.name }))] }] : []),
    { id: 'dam', nome: 'DAM', valor: damFilter, padrao: 'all', mudar: mudar((v) => setDamFilter(v as typeof damFilter)),
      opcoes: [{ valor: 'all', nome: 'Todas' }, { valor: 'paid', nome: 'Paga' }, { valor: 'pending', nome: 'Emitida, falta pagar' }, { valor: 'comunicado', nome: 'Comunicado emitido' }] },
    { id: 'ano', nome: 'Ano', valor: yearFilter, padrao: String(CURRENT_YEAR), mudar: mudar(setYearFilter),
      opcoes: [...availableYears.map((y) => ({ valor: String(y), nome: String(y) })), { valor: 'all', nome: 'Todos os anos' }] },
    { id: 'ordem', nome: 'Ordem', valor: sortBy, padrao: 'default', mudar: mudar((v) => setSortBy(v as typeof sortBy)), opcoes: [
      { valor: 'default', nome: statusFilter === 'active' ? 'Quem espera há mais tempo' : 'Mais recentes' },
      ...(statusFilter === 'archived' ? [{ valor: 'completed_desc', nome: 'Finalização (mais recente)' }, { valor: 'completed_asc', nome: 'Finalização (mais antiga)' }] : []),
      { valor: 'settlement_asc', nome: 'Assentamento (A–Z)' }, { valor: 'settlement_desc', nome: 'Assentamento (Z–A)' },
      { valor: 'created_desc', nome: 'Cadastro (mais recente)' }, { valor: 'created_asc', nome: 'Cadastro (mais antigo)' },
      { valor: 'dam_paid_desc', nome: 'DAM paga (mais recente)' }, { valor: 'dam_paid_asc', nome: 'DAM paga (mais antiga)' }] },
  ];
  const extrasFiltro = [
    ...(filtros.mes ? [{ nome: `Finalizados em ${MESES[Number(filtros.mes) - 1]}`, tirar: () => { setMesFilter(''); setCurrentPage(1); } }] : []),
    ...(exactStatus ? [{ nome: { proximo: 'Somente próximos', in_progress: 'Somente em execução', pending: 'Somente pendentes', completed: 'Somente finalizados', cancelled: 'Somente cancelados' }[exactStatus] ?? exactStatus, tirar: () => { setExactStatus(''); setCurrentPage(1); } }] : []),
    ...(categoryFilter !== 'all' ? [{ nome: `Categoria: ${DEMAND_CATEGORIES.find((c) => c.value === categoryFilter)?.label ?? categoryFilter}`, tirar: () => setCategoryFilter('all') }] : []),
  ];
  // O número do cartão conta todos os abertos: tocar nele mostra todos, para a lista bater com o número.
  const cartoesServico = categoryBuckets.map((b) => {
    const tipo = 'id' in b ? b.id : 'all', categoria = 'value' in b ? b.value : 'all';
    const ligado = b.isType ? demandTypeFilter === tipo : categoryFilter === categoria;
    return {
      id: b.key, nome: b.label, n: b.count, icone: (BUCKET_STYLE[b.styleKey] || BUCKET_STYLE._default).icon, ligado,
      alternar: () => {
        setDemandTypeFilter(ligado ? 'all' : tipo);
        setCategoryFilter(ligado ? 'all' : categoria);
        setCurrentPage(1);
        if (statusFilter !== 'active') return;
        if (!ligado) { if (grupo) grupoAntesDoServico.current = grupo; setGrupo(''); }
        else { if (!grupo && !search) setGrupo(grupoAntesDoServico.current); grupoAntesDoServico.current = ''; }
      },
    };
  });
  // Quem procura um nome quer achar em qualquer situação; ao limpar, volta para onde estava.
  const mudarBusca = (v: string) => {
    if (v && !search && statusFilter === 'active') { grupoAntesDaBusca.current = grupo; setGrupo(''); }
    if (!v && search && grupoAntesDaBusca.current !== null) { setGrupo(grupoAntesDaBusca.current); grupoAntesDaBusca.current = null; }
    setSearch(v);
  };
  const nomeDaMaquina = (id: string | null) => (id ? (machinery as any[]).find((m) => m.id === id && m.is_active)?.name ?? null : null);
  const fichaDe = (s: DbService, fechar: () => void) => {
    const maquinaPara = (op: string) => escolherMaquina(s, op, operatorMachineryMap, {});
    const e = (acao: () => void) => () => { fechar(); acao(); };
    return (
      <FichaRapida
        servico={s} nome={nomeDoProdutor(s)} telefone={producers.find((p) => p.id === s.producer_id)?.phone || s.producers?.phone || undefined}
        lugar={lugarDe(s)} assentamento={settlements.find((a) => a.id === s.settlement_id)?.name} detalheLugar={s.producers?.location_name || undefined}
        operadores={operadoresPara(s, operators as any[], operatorDemandTypesMap, operatorSettlementsMap, pagina?.fila_por_operador ?? {})}
        operadorAtivo={operadorAtivo(s)} precisaOperador={usaOperador(categoriaDe(s))}
        maquinaDe={(op) => { const m = maquinaPara(op); return nomeDaMaquina(m.motivo === 'ja_igual' ? s.machinery_id ?? null : m.machineryId); }}
        acoes={{
          onEditar: e(() => openEditForm(s)),
          onFinalizar: e(() => openFinalizeDialog(s)),
          onCancelar: e(() => openCancelDialog(s)),
          onVerFicha: e(() => openDetail(s)),
          onSituacao: (st) => quickChangeStatus(s, st),
          onPorNaFila: async (op, passarAAtender) => {
            const { machineryId } = maquinaPara(op);
            await updateService.mutateAsync({ id: s.id, operator_id: op, status: 'proximo', completed_at: null, ...(machineryId && nomeDaMaquina(machineryId) ? { machinery_id: machineryId } : {}) });
            // O atendimento já está na fila; se só esta parte falhar, um aviso próprio diz isso.
            if (passarAAtender && s.settlement_id) incluirLugar.mutate({ operatorId: op, settlementId: s.settlement_id });
            fechar();
          },
          onComunicado: isCoordenador ? undefined : e(() => openComunicado(s)),
          onPagamento: isFullAdmin && !jaPagou(s as any) ? e(() => setPagamento({ modo: damEmRevisao(s as any) || postoEmRevisao(s as any) ? 'confirmar' : 'novo', item: itemDoAtendimento(s), forma: postoEmRevisao(s as any) ? 'posto' : 'dam' })) : undefined,
        }}
      />
    );
  };

  // ── loading ───────────────────────────────────────────────────────────────

  if (servicesLoading && listaAntiga) {
    return (
      <AppLayout>
        <PageHeader title="Atendimentos" description="Gerenciar atendimentos" />
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <AppLayout>
      {!listaAntiga ? (
        <AtendimentosPorEspera
          aba={statusFilter} grupo={grupo}
          irPara={(aba, g) => { setStatusFilter(aba); setGrupo(g); grupoAntesDaBusca.current = null; setExactStatus(''); setCurrentPage(1); }}
          resumo={pagina} linhas={linhas} carregando={servicesLoading} trocando={trocandoPagina} erro={erroLista && !pagina} tentarDeNovo={() => tentarDeNovo()}
          busca={search} mudarBusca={mudarBusca}
          servicos={cartoesServico}
          campos={camposFiltro} datas={{ de: dateFrom, ate: dateTo, mudarDe: mudar(setDateFrom), mudarAte: mudar(setDateTo) }} extras={extrasFiltro}
          limparFiltros={() => {
            setOperatorFilter('all'); setDemandTypeFilter('all'); setCategoryFilter('all'); setSettlementFilter('all'); setDamFilter('all');
            setYearFilter(String(CURRENT_YEAR)); setSortBy('default'); setDateFrom(''); setDateTo(''); setExactStatus(''); setMesFilter(''); setCurrentPage(1);
          }}
          pagina={currentPage} porPagina={ITEMS_PER_PAGE} mudarPagina={(n) => { setCurrentPage(n); window.scrollTo({ top: 0 }); }}
          novo={() => { setEditingService(null); setFormOpen(true); }} abrindoNovo={formOpen && !formPronto}
          relatorio={isFullAdmin ? handleExportExecutive : undefined} gerandoRelatorio={gerandoPdf}
          menu={[
            { nome: 'Operador do assentamento', acao: () => setLugarOpen(true) },
            { nome: 'Trocar operador de vários', acao: () => setReassignOpen(true) },
            { nome: 'Importar planilha', acao: () => navigate('/import') },
            { nome: 'Usar a lista antiga', acao: () => trocarVisual(true) },
          ]}
          ficha={fichaDe}
        />
      ) : (<>
      <button type="button" onClick={() => trocarVisual(false)} className="mb-2 text-sm font-medium text-primary underline underline-offset-4">Usar a tela nova</button>
      <PageHeader
        title="Atendimentos"
        description="Gerenciar atendimentos"
        action={{ label: 'Novo', onClick: () => { setEditingService(null); setFormOpen(true); }, icon: formOpen && !formPronto ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" /> }}
      />
      <div className="flex justify-end mb-2">
        <Button variant="outline" size="sm" onClick={() => navigate('/import')}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          Importar Planilha
        </Button>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <Tabs value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setExactStatus(''); setCurrentPage(1); }}>
          <TabsList>
            <TabsTrigger value="active" className="gap-2">
              Ativos <span className="bg-primary/20 text-primary px-2 py-0.5 rounded-full text-xs">{activeCount}</span>
            </TabsTrigger>
            <TabsTrigger value="archived" className="gap-2">
              <CheckCircle className="h-4 w-4" />
              Finalizados <span className="bg-muted px-2 py-0.5 rounded-full text-xs">{archivedCount}</span>
            </TabsTrigger>
            <TabsTrigger value="cancelled" className="gap-2">
              <XCircle className="h-4 w-4" />
              Cancelados <span className="bg-muted px-2 py-0.5 rounded-full text-xs">{cancelledCount}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {exactStatus && (
          <button
            type="button"
            onClick={() => { setExactStatus(''); setCurrentPage(1); }}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary px-3 py-1 text-xs font-medium shrink-0"
            title="Remover filtro de status"
          >
            {exactStatus === 'proximo' ? 'Somente Próximos'
              : exactStatus === 'in_progress' ? 'Somente Em Execução'
              : exactStatus === 'pending' ? 'Somente Pendentes'
              : exactStatus === 'completed' ? 'Somente Finalizados'
              : 'Somente Cancelados'}
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Filtro global de exercício (ano) — padrão: ano atual */}
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground shrink-0">Exercício</Label>
          <Select value={yearFilter} onValueChange={(v) => { setYearFilter(v); setCurrentPage(1); }}>
            <SelectTrigger className="h-9 w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {availableYears.map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
              <SelectItem value="all">Todos os anos</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ── Contagem por tipo/categoria (clicável — filtra) ───────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 mb-4">
        {categoryBuckets.map((b) => {
          const style = BUCKET_STYLE[b.styleKey] || BUCKET_STYLE._default;
          const Icon = style.icon;
          const bValue = (b as { value?: string }).value;
          const active = b.isType ? demandTypeFilter === b.id : categoryFilter === bValue;
          return (
            <button
              key={b.key}
              type="button"
              onClick={() => {
                if (b.isType) {
                  setDemandTypeFilter(active ? 'all' : b.id);
                  setCategoryFilter('all');
                } else {
                  setCategoryFilter(active ? 'all' : (bValue as string));
                  setDemandTypeFilter('all');
                }
                setCurrentPage(1);
              }}
              className={`group relative flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                active
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30 shadow-sm'
                  : 'bg-card hover:bg-muted/40'
              }`}
              title={`Filtrar por ${b.label}`}
            >
              <div className={`shrink-0 p-2 rounded-lg ${style.cls}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className={`text-xl font-black leading-none tabular-nums ${active ? 'text-primary' : 'text-foreground'}`}>
                  {b.count}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 leading-tight line-clamp-2">{b.label}</p>
              </div>
              {active && <X className="absolute top-1.5 right-1.5 h-3 w-3 text-primary/60" />}
            </button>
          );
        })}
      </div>

      {/* ── Filters ──────────────────────────────────────────────────────── */}
      <div className="space-y-2 mb-4">
        {/* Row 1: search + export */}
        <div className="flex gap-2 items-center flex-wrap">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setCurrentPage(1); }} placeholder="Buscar por produtor..." className="flex-1 min-w-[140px]" />
          <Button variant="outline" size="sm" onClick={() => setLugarOpen(true)} className="shrink-0">Operador do assentamento</Button>
          {/* Reatribuir operador em massa (por assentamento/gleba) */}
          <Button variant="outline" size="sm" onClick={() => setReassignOpen(true)} className="gap-1.5 shrink-0" title="Trocar o operador de todos os atendimentos de um assentamento/gleba">
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">Reatribuir operador</span>
          </Button>
          {/* Um único relatório em PDF — segue a aba (Ativos, Finalizados ou Cancelados).
              Restrito a admin pleno (Coordenador não baixa). */}
          {isFullAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExecutive}
              disabled={gerandoPdf}
              className="gap-1.5 shrink-0"
              title={statusFilter === 'archived'
                ? 'Relatório dos atendimentos finalizados (com o filtro atual)'
                : statusFilter === 'cancelled'
                  ? 'Relatório dos atendimentos cancelados (com o filtro atual)'
                  : 'Relatório dos atendimentos ativos (com o filtro atual)'}
            >
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">Relatório (PDF)</span>
            </Button>
          )}
        </div>

        {/* Filtros — painel destacado (mais fácil de identificar) */}
        <div className="rounded-lg border border-primary/25 bg-primary/[0.05] p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
            <SlidersHorizontal className="h-4 w-4" /> Filtros
          </div>
          <div className="flex gap-2 items-center flex-wrap">
          {/* Demand type */}
          <Select value={demandTypeFilter} onValueChange={(v) => { setDemandTypeFilter(v); setCurrentPage(1); }}>
            <SelectTrigger className="w-[140px] sm:w-[170px]">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              {demandTypes.filter(d => (d as any).category !== 'entregas').map(d => (
                <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Settlement */}
          <Select value={settlementFilter} onValueChange={(v) => { setSettlementFilter(v); setCurrentPage(1); }}>
            <SelectTrigger className="w-[150px] sm:w-[180px]">
              <SelectValue placeholder="Assentamento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos assentamentos</SelectItem>
              {(settlements as any[]).map((s: any) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Gleba — só aparece para assentamentos que têm glebas */}
          {settlementGlebas.length > 0 && (
            <Select value={glebaFilter} onValueChange={(v) => { setGlebaFilter(v); setCurrentPage(1); }}>
              <SelectTrigger className="w-[140px] sm:w-[170px]">
                <SelectValue placeholder="Gleba" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as glebas</SelectItem>
                {settlementGlebas.map((g) => (
                  <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Ordenação */}
          <Select value={sortBy} onValueChange={(v) => { setSortBy(v as typeof sortBy); setCurrentPage(1); }}>
            <SelectTrigger className="w-[160px] sm:w-[190px]">
              <SelectValue placeholder="Ordenar" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Ordem padrão</SelectItem>
              {statusFilter === 'archived' && (
                <>
                  <SelectItem value="completed_desc">Finalização (mais recente)</SelectItem>
                  <SelectItem value="completed_asc">Finalização (mais antiga)</SelectItem>
                </>
              )}
              <SelectItem value="settlement_asc">Assentamento (A–Z)</SelectItem>
              <SelectItem value="settlement_desc">Assentamento (Z–A)</SelectItem>
              <SelectItem value="created_desc">Cadastro (mais recente)</SelectItem>
              <SelectItem value="created_asc">Cadastro (mais antigo)</SelectItem>
              <SelectItem value="dam_paid_desc">DAM paga (mais recente)</SelectItem>
              <SelectItem value="dam_paid_asc">DAM paga (mais antiga)</SelectItem>
            </SelectContent>
          </Select>

          {/* Filtro por situação da DAM */}
          <Select value={damFilter} onValueChange={(v) => { setDamFilter(v as typeof damFilter); setCurrentPage(1); }}>
            <SelectTrigger className="w-[140px] sm:w-[160px]">
              <SelectValue placeholder="DAM" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">DAM: todas</SelectItem>
              <SelectItem value="paid">DAM paga</SelectItem>
              <SelectItem value="pending">DAM pendente</SelectItem>
              <SelectItem value="comunicado">Comunicado emitido</SelectItem>
            </SelectContent>
          </Select>

          {/* Date from */}
          <div className="flex items-center gap-1">
            <Label className="text-xs text-muted-foreground shrink-0">De</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
              className="h-9 w-[130px] text-sm"
            />
          </div>

          {/* Date to */}
          <div className="flex items-center gap-1">
            <Label className="text-xs text-muted-foreground shrink-0">Até</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
              className="h-9 w-[130px] text-sm"
            />
          </div>

          {/* Clear filters button — only when something is active */}
          {(demandTypeFilter !== 'all' || categoryFilter !== 'all' || settlementFilter !== 'all' || dateFrom || dateTo || damFilter !== 'all' || filtros.mes || filtros.operador) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDemandTypeFilter('all');
                setCategoryFilter('all');
                setSettlementFilter('all');
                setDateFrom('');
                setDateTo('');
                setDamFilter('all');
                setMesFilter('');
                setOperatorFilter('all');
                setCurrentPage(1);
              }}
              className="gap-1 text-muted-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Limpar
            </Button>
          )}
          </div>
        </div>

        {/* Active category chip (navegação vinda da Análise) */}
        {categoryFilter !== 'all' && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-primary/10 text-primary border border-primary/20 rounded-full px-3 py-1">
              Categoria: {DEMAND_CATEGORIES.find(c => c.value === categoryFilter)?.label ?? categoryFilter}
              <button
                type="button"
                aria-label="Remover filtro de categoria"
                onClick={() => setCategoryFilter('all')}
                className="hover:text-primary/70"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          </div>
        )}
      </div>

      <div className={cn('transition-opacity duration-200', trocandoPagina && 'opacity-60')} aria-busy={trocandoPagina}>
      <DataTable
        data={services}
        columns={columns}
        keyExtractor={(s) => s.id}
        emptyMessage={erroLista ? 'Não foi possível carregar os atendimentos. Confira a internet e tente de novo.' : statusFilter === 'active' ? 'Nenhum atendimento ativo' : statusFilter === 'cancelled' ? 'Nenhum atendimento cancelado' : 'Nenhum atendimento finalizado'}
      />
      {erroLista && (
        <Button variant="outline" className="mt-3" onClick={() => tentarDeNovo()}>Tentar de novo</Button>
      )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-sm text-muted-foreground">
            {totalFiltrado} registro(s) · página {safePage} de {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={safePage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .reduce<(number | '…')[]>((acc, p, idx, arr) => {
                if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('…');
                acc.push(p);
                return acc;
              }, [])
              .map((p, i) =>
                p === '…'
                  ? <span key={`ellipsis-${i}`} className="px-2 text-muted-foreground text-sm">…</span>
                  : (
                    <Button
                      key={p}
                      variant={safePage === p ? 'default' : 'outline'}
                      size="icon"
                      onClick={() => setCurrentPage(p as number)}
                      className="w-8 h-8 text-xs"
                    >
                      {p}
                    </Button>
                  )
              )}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
      </>)}

      {/* Detail Sheet */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-left">Detalhes do Atendimento</SheetTitle>
          </SheetHeader>
          {detailService && (
            <ServiceDetailView
              service={detailService}
              producer={detailProducerFull ? {
                name: detailProducerFull.name,
                cpf: detailProducerFull.cpf,
                phone: detailProducerFull.phone || detailService.producers?.phone || undefined,
                ...(detailProperty ? {
                  location_name: [detailProperty.name, detailService.producers?.location_name].filter(Boolean).join(' — ') || undefined,
                  latitude: detailService.producers?.latitude ?? undefined,
                  longitude: detailService.producers?.longitude ?? undefined,
                } : {
                  location_name: detailProducerFull.location_name || detailService.producers?.location_name || undefined,
                  latitude: detailProducerFull.latitude ?? detailService.producers?.latitude ?? undefined,
                  longitude: detailProducerFull.longitude ?? detailService.producers?.longitude ?? undefined,
                }),
              } : detailService.producers ? {
                name: detailService.producers.name,
                cpf: '',
                phone: detailService.producers.phone || undefined,
                location_name: detailService.producers.location_name || undefined,
                latitude: detailService.producers.latitude ?? undefined,
                longitude: detailService.producers.longitude ?? undefined,
              } : null}
              demandType={detailDemandType ? { name: detailDemandType.name } : null}
              settlement={detailSettlement ? { name: detailSettlement.name } : null}
              gleba={detailGleba}
              location={detailLocation ? { name: detailLocation.name } : null}
              onEdit={() => openEditForm(detailService)}
              onDelete={canDelete ? () => openDeleteDialog(detailService) : undefined}
              onFinalize={detailService.status !== 'completed' ? () => openFinalizeDialog(detailService) : undefined}
              onCancel={() => openCancelDialog(detailService)}
              onComunicado={() => openComunicado(detailService)}
              onOficioRestituicao={() => openOficioRestituicao(detailService)}
              onConfirmarRestituicao={() => setRestituicaoAcao({ service: detailService, acao: 'confirmar' })}
              onDesfazerRestituicao={isFullAdmin ? () => setRestituicaoAcao({ service: detailService, acao: 'desfazer' }) : undefined}
            />
          )}
        </SheetContent>
      </Sheet>

      {/* Finalize Dialog — with custom date (admin) or simple confirm (operator) */}
      <Dialog open={finalizeDialogOpen} onOpenChange={setFinalizeDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Finalizar Atendimento</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              {isAdmin
                ? 'Defina a data de finalização e confirme.'
                : 'Ao finalizar, este atendimento será arquivado.'}
            </p>
            {isAdmin && (
              <div className="space-y-1.5">
                <Label htmlFor="finalize-date">Data de Finalização</Label>
                <Input
                  id="finalize-date"
                  type="date"
                  value={finalizeDate}
                  onChange={e => setFinalizeDate(e.target.value)}
                />
              </div>
            )}
            {isAdmin && (
              <div className="space-y-1.5">
                <Label>Fotos do atendimento</Label>
                <SeletorFotos fotos={fotosFinalizacao} onChange={setFotosFinalizacao} />
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setFinalizeDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-success hover:bg-success/90 text-white"
              onClick={handleFinalize}
              disabled={isAdmin && !finalizeDate}
            >
              <CheckCircle className="h-4 w-4 mr-2" />
              Finalizar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancelamento — motivo obrigatório; ofício de restituição da DAM opcional */}
      <CancelamentoRestituicaoDialog
        alvo={cancelAlvo}
        modo={cancelModo}
        podeGerarOficio={!isCoordenador}
        onClose={() => setCancelAlvo(null)}
      />

      <JanelaPagamento pedido={pagamento} fechar={() => setPagamento(null)} />

      {/* Confirmar / desfazer a restituição da DAM */}
      <ConfirmDialog
        open={!!restituicaoAcao}
        onOpenChange={(o) => { if (!o) setRestituicaoAcao(null); }}
        title={restituicaoAcao?.acao === 'desfazer' ? 'Desfazer confirmação da restituição' : 'Confirmar restituição da DAM'}
        description={restituicaoAcao?.acao === 'desfazer'
          ? 'A restituição volta a ficar pendente e o valor volta a contar no total de DAMs do produtor.'
          : `Confirma que o valor de ${(Number(restituicaoAcao?.service.restituicao_valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} foi restituído ao produtor? O valor será descontado do total de DAMs dele e da arrecadação.`}
        onConfirm={handleRestituicao}
        confirmLabel={restituicaoAcao?.acao === 'desfazer' ? 'Desfazer' : 'Confirmar restituição'}
      />

      {/* Comunicado de DAM */}
      <ComunicadoDamDialog
        open={comunicadoOpen}
        onOpenChange={setComunicadoOpen}
        source={comunicadoSource}
      />

      {/* Service Form */}
      <ServiceForm
        open={formPronto}
        onOpenChange={(o) => { setFormOpen(o); if (!o) setProdutorInicial(''); }}
        produtorInicial={produtorInicial}
        isAdmin={isAdmin}
        damPrecisaRevisao={isCoordenador}
        service={servicoNoFormulario}
        producers={mappedProducers}
        settlements={mappedSettlements}
        locations={mappedLocations}
        demandTypes={mappedDemandTypes}
        operators={(operators || []).filter(op => op.is_active).map(op => ({ id: op.id, name: op.name }))}
        machinery={(machinery || []).filter((m: any) => m.is_active).map((m: any) => ({ id: m.id, name: m.name, patrimony_number: m.patrimony_number }))}
        operatorMachineryMap={operatorMachineryMap}
        operatorSettlementsMap={operatorSettlementsMap}
        operatorGlebasMap={operatorGlebasMap}
        glebaSettlementMap={glebaSettlementMap}
        operatorDemandTypesMap={operatorDemandTypesMap}
        responsibleTechnicians={(responsibleTechnicians as any[]).filter((t: any) => t.is_active).map((t: any) => ({ id: t.id, name: t.name, cargo: t.cargo }))}
        indicadores={indicadores.filter((i) => i.is_active || i.id === (editingService as any)?.indicado_por)}
        producerProperties={producerProperties}
        onSubmit={editingService ? handleEdit : handleCreate}
      />

      <OperadorDoAssentamento
        aberto={lugarOpen} mudarAberto={setLugarOpen} inicial={settlementFilter === 'all' ? '' : settlementFilter}
        assentamentos={settlements} operadores={operators as any[]}
        categoriaDoTipo={(t) => catOfType.get(t)} nomeDoTipo={(t) => demandTypes.find((d) => d.id === t)?.name}
        tiposDe={operatorDemandTypesMap} lugaresDe={operatorSettlementsMap}
        maquinaPara={(s, op) => { const m = escolherMaquina(s, op, operatorMachineryMap, {}).machineryId; return m && nomeDaMaquina(m) ? m : null; }}
      />

      <ReassignOperatorDialog open={reassignOpen} onOpenChange={setReassignOpen} />

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Excluir Atendimento"
        description="Tem certeza que deseja excluir este atendimento? Esta ação não pode ser desfeita."
        onConfirm={handleDelete}
        confirmLabel="Excluir"
        variant="destructive"
      />
    </AppLayout>
  );
}
