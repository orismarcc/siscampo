import { useMemo, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { NovoMotorista } from '@/components/equipe/MotoristasTab';
import { OperatorForm } from '@/components/forms/OperatorForm';
import { RedefinirSenhaDialog } from '@/components/RedefinirSenhaDialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useExcluirIndicador, useSalvarIndicador } from '@/hooks/useColaboradores';
import { useAtivarMotorista } from '@/hooks/useMotoristas';
import { useCreateInternalUser, useCreateOperator, useDeleteOperator, useToggleOperatorStatus, useUpdateOperator, useUpdateUserProfile } from '@/hooks/useOperatorData';
import {
  useCreateResponsibleTechnician, useDeleteResponsibleTechnician, useDemandTypes, useDriverLicense, useGlebas, useMachinery, useOperatorDemandTypes, useOperatorGlebas, useOperatorMachinery,
  useOperatorSettlements, useSetDriverLicense, useSetOperatorDemandTypes, useSetOperatorGlebas, useSetOperatorMachinery, useSetOperatorSettlements, useSettlements, useUpdateResponsibleTechnician,
} from '@/hooks/useSupabaseData';
import { emAberto, type Grupo, type Pessoa } from '@/lib/colaboradores';
import type { Acao } from './Ficha';
import { AdminEditForm, FUNCOES_EQUIPE, TechnicianForm, type PessoaEquipe } from './Formularios';
import { FormIndicador } from './FormIndicador';

export type Pedido = { novo: Grupo } | { acao: Acao; pessoa: Pessoa };

const Caixa = ({ titulo, texto, fechar, children }: { titulo: string; texto?: ReactNode; fechar: () => void; children: ReactNode }) => (
  <Dialog open onOpenChange={(o) => !o && fechar()}>
    <DialogContent className="max-h-[92dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>{titulo}</DialogTitle><DialogDescription className={texto ? 'text-[15px] text-foreground/75' : 'sr-only'}>{texto ?? titulo}</DialogDescription></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
);

function useOpcoes() {
  const { data: tipos = [] } = useDemandTypes(), { data: maquinas = [] } = useMachinery(), { data: lugares = [] } = useSettlements(), { data: glebas = [] } = useGlebas();
  return useMemo(() => {
    const ativos = (l: unknown) => (l as any[]).filter((x) => x.is_active ?? true).map((x) => ({ id: x.id, name: x.name }));
    return {
      demandTypes: ativos((tipos as any[]).filter((d) => d.category !== 'entregas')), // entregas têm fluxo próprio
      machinery: ativos(maquinas), settlements: ativos(lugares), glebas: (glebas as any[]).map((g) => ({ id: g.id, name: g.name, settlement_id: g.settlement_id })),
    };
  }, [tipos, maquinas, lugares, glebas]);
}
/** Gravações do que cada operador pode atender. */
function useGravar() {
  const perfil = useUpdateUserProfile(), tipos = useSetOperatorDemandTypes(), maquinas = useSetOperatorMachinery(), lugares = useSetOperatorSettlements(), glebas = useSetOperatorGlebas(), cnh = useSetDriverLicense();
  return { perfil, tipos, maquinas, lugares, glebas, cnh, ocupado: [perfil, tipos, maquinas, lugares, glebas, cnh].some((m) => m.isPending) };
}

/** CPF e foto só são gravados se mudaram: se não carregaram, salvar não apaga o que está guardado. */
const soSeMudou = (p: Pessoa, cpf?: string | null, foto?: string | null) => ({ ...((cpf ?? '') !== (p.documento ?? '') ? { cpf: cpf ?? '' } : {}), ...((foto ?? null) !== p.foto ? { avatar_url: foto ?? null } : {}) });

function NovoOperador({ fechar }: { fechar: () => void }) {
  const opcoes = useOpcoes(), g = useGravar(), criar = useCreateOperator();
  const salvar = async (d: any) => {
    const u = await criar.mutateAsync({ name: d.name, email: d.email, password: d.password });
    if (u?.id) {
      if (d.cpf || d.avatarUrl) await g.perfil.mutateAsync({ id: u.id, cpf: d.cpf || undefined, avatar_url: d.avatarUrl ?? undefined });
      await g.tipos.mutateAsync({ operatorId: u.id, demandTypeIds: d.demandTypeIds });
      await g.maquinas.mutateAsync({ operatorId: u.id, machineryIds: d.machineryIds });
      await g.cnh.mutateAsync({ operatorId: u.id, nome: d.name, numero: d.cnhNumero, categoria: d.cnhCategoria, validade: d.cnhValidade });
    }
    fechar();
  };
  return <Caixa titulo="Novo operador" texto="Os assentamentos dele são escolhidos depois, em Atendimentos." fechar={fechar}><OperatorForm mode="create" onSubmit={salvar} onCancel={fechar} isLoading={criar.isPending || g.ocupado} {...opcoes} /></Caixa>;
}

function NovoDaEquipe({ fechar }: { fechar: () => void }) {
  const opcoes = useOpcoes(), g = useGravar(), criar = useCreateInternalUser();
  const salvar = async (d: any) => {
    const cargo = d.jobTitle || 'Assistente de Campo', u = await criar.mutateAsync({ name: d.name, email: d.email, password: d.password, role: 'admin', jobTitle: cargo });
    if (u?.id) {
      if (d.cpf || d.avatarUrl) await g.perfil.mutateAsync({ id: u.id, cpf: d.cpf || undefined, avatar_url: d.avatarUrl ?? undefined });
      // Só o Assistente de Campo tem restrições; os demais cargos veem tudo.
      if (cargo === 'Assistente de Campo') {
        await g.tipos.mutateAsync({ operatorId: u.id, demandTypeIds: d.demandTypeIds });
        await g.maquinas.mutateAsync({ operatorId: u.id, machineryIds: d.machineryIds });
        await g.lugares.mutateAsync({ operatorId: u.id, settlementIds: d.settlementIds });
        await g.glebas.mutateAsync({ operatorId: u.id, glebaIds: d.glebaIds });
      }
    }
    fechar();
  };
  return (
    <Caixa titulo="Novo integrante da equipe interna" texto="O Assistente de Campo só vê os maquinários e assentamentos marcados. Os outros cargos veem tudo." fechar={fechar}>
      <OperatorForm mode="create" roleOptions={FUNCOES_EQUIPE} initialRole="Assistente de Campo" onSubmit={salvar} onCancel={fechar} isLoading={criar.isPending || g.ocupado} {...opcoes} />
    </Caixa>
  );
}

function EditarOperador({ p, fechar }: { p: Pessoa; fechar: () => void }) {
  const opcoes = useOpcoes(), g = useGravar(), mudar = useUpdateOperator();
  const tipos = useOperatorDemandTypes(p.id), maquinas = useOperatorMachinery(p.id), lugares = useOperatorSettlements(p.id), glebas = useOperatorGlebas(p.id), cnh = useDriverLicense(p.id);
  const partes = [tipos, maquinas, lugares, glebas], falhou = partes.some((q) => q.isError);
  const salvar = async (d: any) => {
    await mudar.mutateAsync({ userId: p.id, name: d.name });
    await g.perfil.mutateAsync({ id: p.id, ...soSeMudou(p, d.cpf, d.avatarUrl) });
    await g.tipos.mutateAsync({ operatorId: p.id, demandTypeIds: d.demandTypeIds });
    await g.maquinas.mutateAsync({ operatorId: p.id, machineryIds: d.machineryIds });
    // Assentamentos e glebas não são tocados aqui: são escolhidos em Atendimentos.
    await g.cnh.mutateAsync({ operatorId: p.id, nome: d.name, numero: d.cnhNumero, categoria: d.cnhCategoria, validade: d.cnhValidade });
    fechar();
  };
  return (
    <Caixa titulo="Editar operador" fechar={fechar}>
      {/* Sem os dados atuais, salvar apagaria o que ele já tem: o formulário só abre com tudo carregado. */}
      {falhou ? <p role="alert">Não foi possível carregar os dados deste operador. Feche e tente de novo.</p>
        : partes.some((q) => q.isLoading) || cnh.isLoading ? <div role="status" aria-label="Carregando" className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          : <OperatorForm mode="edit" defaultValues={{ name: p.nome, email: p.email ?? '', cpf: p.documento ?? '', avatarUrl: p.foto }} onSubmit={salvar} onCancel={fechar} isLoading={mudar.isPending || g.ocupado} {...opcoes}
              initialDemandTypeIds={tipos.data ?? []} initialMachineryIds={maquinas.data ?? []} initialSettlementIds={lugares.data ?? []} initialGlebaIds={glebas.data ?? []} initialCnh={cnh.data} />}
    </Caixa>
  );
}

function EditarEquipe({ p, fechar }: { p: Pessoa; fechar: () => void }) {
  const { isFullAdmin } = useAuth(), salvar = useUpdateUserProfile();
  return (
    <Caixa titulo="Editar integrante da equipe" fechar={fechar}>
      <AdminEditForm initial={{ name: p.nome, cpf: p.documento, avatarUrl: p.foto, jobTitle: p.original.jobTitle }} isPending={salvar.isPending} canEditFunction={isFullAdmin} onCancel={fechar}
        onSubmit={(d) => salvar.mutate({ id: p.id, name: d.name, ...soSeMudou(p, d.cpf, d.avatarUrl), ...(isFullAdmin ? { job_title: d.jobTitle } : {}) }, { onSuccess: fechar })} />
    </Caixa>
  );
}

function Tecnico({ p, equipe, fechar }: { p?: Pessoa; equipe: PessoaEquipe[]; fechar: () => void }) {
  const criar = useCreateResponsibleTechnician(), mudar = useUpdateResponsibleTechnician();
  return (
    <Caixa titulo={p ? 'Editar responsável técnico' : 'Novo responsável técnico'} fechar={fechar}>
      <TechnicianForm initial={p?.original} equipe={p ? [] : equipe} isPending={criar.isPending || mudar.isPending} onCancel={fechar}
        onSubmit={(d) => { const x = { name: d.name, cpf: d.cpf || null, cargo: d.cargo || null, photo_url: d.photoUrl }; if (p) mudar.mutate({ id: p.id, ...x }, { onSuccess: fechar }); else criar.mutate(x, { onSuccess: fechar }); }} />
    </Caixa>
  );
}

function Situacao({ p, fechar }: { p: Pessoa; fechar: () => void }) {
  const operador = useToggleOperatorStatus(), tecnico = useUpdateResponsibleTechnician(), motorista = useAtivarMotorista(), indicador = useSalvarIndicador();
  const is_active = !p.ativo, abertos = emAberto(p.numeros), entra = p.grupo === 'operador' || p.grupo === 'motorista';
  const texto = is_active ? (entra ? 'A pessoa volta a entrar no sistema.' : 'O nome volta a aparecer nas listas de escolha.')
    : [entra ? 'A pessoa não entra mais no sistema.' : 'O nome some das listas de escolha.', 'O histórico continua guardado e dá para ativar de novo quando quiser.',
      p.grupo === 'operador' && abertos ? `${abertos === 1 ? '1 serviço em aberto continua' : `${abertos} serviços em aberto continuam`} no nome dela até alguém escolher outro operador.` : ''].filter(Boolean).join(' ');
  const confirmar = () => {
    if (p.grupo === 'operador') operador.mutate({ userId: p.id, is_active });
    else if (p.grupo === 'tecnico') tecnico.mutate({ id: p.id, is_active });
    else if (p.grupo === 'motorista') motorista.mutate({ userId: p.id, is_active });
    else if (p.grupo === 'indica') indicador.mutate({ id: p.id, is_active });
    fechar();
  };
  return <ConfirmDialog open onOpenChange={(o) => !o && fechar()} title={`${is_active ? 'Ativar' : 'Desativar'} ${p.nome}?`} description={texto} confirmLabel={is_active ? 'Ativar' : 'Desativar'} onConfirm={confirmar} />;
}

function Excluir({ p, fechar }: { p: Pessoa; fechar: () => void }) {
  const operador = useDeleteOperator(), tecnico = useDeleteResponsibleTechnician(), indicador = useExcluirIndicador();
  const apagar = p.grupo === 'operador' ? operador : p.grupo === 'tecnico' ? tecnico : indicador;
  return <ConfirmDialog open onOpenChange={(o) => !o && fechar()} variant="destructive" title={`Excluir ${p.nome}?`} confirmLabel="Excluir" onConfirm={() => { apagar.mutate(p.id); fechar(); }}
    description="O cadastro some de vez e não dá para desfazer. Para só tirar das listas e guardar o histórico, use Desativar." />;
}

/** Todas as janelas de cadastro da tela, uma de cada vez. */
export function Cadastros({ pedido, pessoas, fechar }: { pedido: Pedido | null; pessoas: Pessoa[]; fechar: () => void }) {
  const equipe = useMemo<PessoaEquipe[]>(() => pessoas.filter((p) => p.grupo === 'equipe' || p.grupo === 'operador').map((p) => ({ id: p.id, name: p.nome, cpf: p.documento, cargo: p.grupo === 'operador' ? 'Operador' : p.original.jobTitle || '', avatarUrl: p.foto, grupo: p.grupo === 'operador' ? 'Operadores' : 'Equipe interna' })), [pessoas]);
  if (!pedido) return null;
  if ('novo' in pedido) {
    if (pedido.novo === 'operador') return <NovoOperador fechar={fechar} />;
    if (pedido.novo === 'equipe') return <NovoDaEquipe fechar={fechar} />;
    if (pedido.novo === 'tecnico') return <Tecnico equipe={equipe} fechar={fechar} />;
    if (pedido.novo === 'motorista') return <NovoMotorista aberto fechar={fechar} />;
    return <Caixa titulo="Novo nome para indicações" fechar={fechar}><FormIndicador fechar={fechar} /></Caixa>;
  }
  const { acao, pessoa: p } = pedido;
  if (acao === 'senha') return <RedefinirSenhaDialog pessoa={{ id: p.id, name: p.nome }} onClose={fechar} />;
  if (acao === 'situacao') return <Situacao p={p} fechar={fechar} />;
  if (acao === 'excluir') return <Excluir p={p} fechar={fechar} />;
  if (p.grupo === 'operador') return <EditarOperador p={p} fechar={fechar} />;
  if (p.grupo === 'equipe') return <EditarEquipe p={p} fechar={fechar} />;
  if (p.grupo === 'tecnico') return <Tecnico p={p} equipe={equipe} fechar={fechar} />;
  return <Caixa titulo="Editar" fechar={fechar}><FormIndicador inicial={p.original} fechar={fechar} /></Caixa>;
}
