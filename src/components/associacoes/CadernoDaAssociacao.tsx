// Na página da associação: os produtores que ELA cadastrou e quem tem acesso ao caderno.
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2, Plus } from 'lucide-react';
import { Janela } from '@/components/analises/Janela';
import { FichaDados, Marca } from '@/components/caderno/FichaDados';
import { Falhou, TECLA } from '@/components/entregas/Pecas';
import { Vazio } from '@/components/associacoes/Pecas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useAssociados } from '@/hooks/useCaderno';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { acharAssociados, type Associado } from '@/lib/caderno';
import { friendlyDbError } from '@/lib/dbErrors';

const PARTE = 30, CAMPO = 'mt-1.5 h-12 text-base';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export function ProdutoresDaAssociacao({ associacaoId }: { associacaoId: string }) {
  const q = useAssociados(associacaoId), [busca, setBusca] = useState(''), [limite, setLimite] = useState(PARTE), [ver, setVer] = useState<Associado | null>(null);
  if (!q.data) return q.isError ? <Falhou texto="Não foi possível carregar os produtores." tentar={() => void q.refetch()} /> : <Skeleton className="h-56 rounded-2xl" />;
  if (!q.data.length) return <Vazio>A associação ainda não cadastrou nenhum produtor.</Vazio>;
  const achados = acharAssociados(q.data, busca);
  return <div className="space-y-3">
    <p className="ass-como">Cadastro feito pela própria associação. Só ela altera.</p>
    <div><Label htmlFor="ass-q" className="text-base font-semibold">Procurar por nome ou CPF</Label><Input id="ass-q" className={CAMPO} autoComplete="off" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(PARTE); }} /></div>
    {!achados.length ? <Vazio>Ninguém encontrado.</Vazio> : <ul className="ass-lst">{achados.slice(0, limite).map((p) => <li key={p.id}><button type="button" className="ass-ln" onClick={() => setVer(p)}><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{p.nome}</strong><Marca sim={p.associado} /><span className="block text-[15px] text-foreground/75">{p.comunidade}</span></span><span className="ent-link !min-h-0 shrink-0">Ver ficha<ChevronRight aria-hidden className="h-5 w-5" /></span></button></li>)}</ul>}
    {achados.length > limite && <button type="button" className={`${TECLA} w-full`} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {achados.length - limite})</button>}
    {ver && <Janela aberta fechar={() => setVer(null)} titulo={ver.nome}><FichaDados p={ver} /></Janela>}
  </div>;
}

interface Acesso { user_id: string; funcao: 'presidente' | 'colaborador'; nome: string; email: string; ativo: boolean }

async function chamar(method: 'POST' | 'PUT', body: unknown) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sessão expirada. Entre novamente.');
  const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-users`, { method, headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Falha na operação');
}

export function AcessoAoCaderno({ associacaoId }: { associacaoId: string }) {
  const { isFullAdmin } = useAuth(), { toast } = useToast(), qc = useQueryClient(), ocupado = useRef(false), chave = ['associacao_usuarios', associacaoId];
  const q = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data: l, error } = await db.from('associacao_usuarios').select('user_id, funcao').eq('associacao_id', associacaoId).order('created_at');
      if (error) throw error;
      const ids = (l ?? []).map((x: Acesso) => x.user_id);
      if (!ids.length) return [] as Acesso[];
      const [p, r] = await Promise.all([db.from('profiles').select('id, name, email').in('id', ids), db.from('user_roles').select('user_id, is_active').in('user_id', ids)]);
      if (p.error || r.error) throw p.error ?? r.error;
      return (l as Acesso[]).map((x) => { const pf = p.data.find((y: { id: string }) => y.id === x.user_id); return { ...x, nome: pf?.name ?? 'Sem nome', email: pf?.email ?? '', ativo: !!r.data.find((y: { user_id: string }) => y.user_id === x.user_id)?.is_active }; });
    },
  });
  const [novo, setNovo] = useState(false), [senhaDe, setSenhaDe] = useState<Acesso | null>(null);
  const [nome, setNome] = useState(''), [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [funcao, setFuncao] = useState<'presidente' | 'colaborador'>('presidente');
  const fechar = () => { setNovo(false); setSenhaDe(null); setSenha(''); };
  const m = useMutation({
    mutationFn: ({ method, body }: { method: 'POST' | 'PUT'; body: unknown; ok: string }) => chamar(method, body),
    onSuccess: (_d, v) => { toast({ title: v.ok }); if (v.method === 'POST') { setNome(''); setEmail(''); } fechar(); },
    onSettled: () => { ocupado.current = false; void qc.invalidateQueries({ queryKey: chave }); },
    onError: (e: Error) => toast({ title: 'Não foi feito', description: friendlyDbError(e), variant: 'destructive' }),
  });
  const enviar = (v: Parameters<typeof m.mutate>[0]) => { if (ocupado.current) return; ocupado.current = true; m.mutate(v); };
  const falta = senhaDe ? senha.length < 8 : nome.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email.trim()) || senha.length < 8;

  return <section className="mt-5">
    <h2 className="mb-2.5 text-[19px] font-bold tracking-tight">Acesso ao caderno</h2>
    <p className="ass-como mb-3">Quem entra aqui vê só o caderno desta associação. Não vê nada do cadastro da Secretaria.</p>
    {!q.data ? (q.isError ? <Falhou texto="Não foi possível carregar os acessos." tentar={() => void q.refetch()} /> : <Skeleton className="h-24 rounded-2xl" />) : <>
      {q.data.length ? <ul className="ass-lst mb-3">{q.data.map((a) => <li key={a.user_id} className="flex flex-wrap items-center gap-2 p-3.5"><div className="min-w-0 flex-[1_1_200px]"><strong className="block break-words leading-tight">{a.nome}</strong><span className="block break-all text-[15px] text-foreground/75">{a.email}</span><span className="text-[15px]">{a.funcao === 'presidente' ? 'Presidente' : 'Colaborador'}{!a.ativo && ', desativado'}</span></div>
        {isFullAdmin && <div className="flex gap-2"><button type="button" className={TECLA} onClick={() => setSenhaDe(a)}>Nova senha</button><button type="button" className={TECLA} disabled={m.isPending} onClick={() => enviar({ method: 'PUT', body: { userId: a.user_id, is_active: !a.ativo }, ok: a.ativo ? 'Acesso desativado' : 'Acesso reativado' })}>{a.ativo ? 'Desativar' : 'Reativar'}</button></div>}</li>)}</ul> : <Vazio>Ninguém desta associação tem acesso ainda.</Vazio>}
      {isFullAdmin ? <Button className="vivo-tecla mt-3 h-12 text-base" onClick={() => setNovo(true)}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Criar acesso</Button> : <p className="mt-2">Só Secretário, Diretor ou Supervisor criam acesso.</p>}
    </>}
    {(novo || senhaDe) && <Janela aberta fechar={() => { if (!m.isPending) fechar(); }} titulo={senhaDe ? `Nova senha de ${senhaDe.nome}` : 'Criar acesso'} pe={<Button className="vivo-tecla h-12 w-full text-base" disabled={falta || m.isPending} onClick={() => enviar(senhaDe ? { method: 'PUT', body: { userId: senhaDe.user_id, password: senha }, ok: 'Senha trocada' } : { method: 'POST', body: { name: nome.trim(), email: email.trim(), password: senha, role: 'associacao', associacaoId, funcao }, ok: 'Acesso criado' })}>{m.isPending && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}{senhaDe ? 'Trocar senha' : 'Criar acesso'}</Button>}>
      <div className="space-y-3.5">
        {!senhaDe && <><div><Label htmlFor="ac-nome" className="text-base font-semibold">Nome</Label><Input id="ac-nome" className={CAMPO} autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div><Label htmlFor="ac-email" className="text-base font-semibold">E-mail</Label><Input id="ac-email" type="email" className={CAMPO} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div role="group" aria-label="Função" className="flex gap-2">{(['presidente', 'colaborador'] as const).map((f) => <button key={f} type="button" aria-pressed={funcao === f} onClick={() => setFuncao(f)} className={`${TECLA} flex-1 capitalize aria-pressed:!bg-primary aria-pressed:text-primary-foreground`}>{f}</button>)}</div></>}
        <div><Label htmlFor="ac-senha" className="text-base font-semibold">Senha (8 letras ou mais)</Label><Input id="ac-senha" type="password" autoComplete="new-password" className={CAMPO} value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
      </div>
    </Janela>}
  </section>;
}
