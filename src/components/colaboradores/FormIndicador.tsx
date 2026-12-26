import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AvatarUpload } from '@/components/AvatarUpload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useSalvarIndicador } from '@/hooks/useColaboradores';
import type { Indicador } from '@/lib/colaboradores';

const CAMPOS = ['nome', 'funcao', 'cargo', 'partido', 'telefone', 'email', 'nascimento', 'naturalidade', 'biografia', 'link'] as const;
type Chave = (typeof CAMPOS)[number];

/** Cadastro de quem indica atendimentos. Só o nome é obrigatório. */
export function FormIndicador({ inicial, fechar }: { inicial?: Indicador; fechar: () => void }) {
  const salvar = useSalvarIndicador(), [foto, setFoto] = useState<string | null>(inicial?.foto_url ?? null), [mais, setMais] = useState(!!inicial);
  const [f, setF] = useState(() => Object.fromEntries(CAMPOS.map((c) => [c, inicial?.[c] ?? (c === 'funcao' ? 'Vereador(a)' : '')])) as Record<Chave, string>);
  const link = f.link.trim(), linkRuim = !!link && !/^https:\/\/\S+$/.test(link), pronto = f.nome.trim().length >= 2 && !linkRuim;
  const campo = (c: Chave, nome: string, extra: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5"><Label htmlFor={`ind-${c}`} className="text-[15px]">{nome}</Label><Input id={`ind-${c}`} className="h-12 text-base" value={f[c]} onChange={(e) => setF({ ...f, [c]: e.target.value })} {...extra} /></div>
  );
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      if (!pronto) return;
      const dados = Object.fromEntries(CAMPOS.map((c) => [c, f[c].trim() || (c === 'funcao' ? 'Vereador(a)' : null)]));
      salvar.mutate({ ...(inicial ? { id: inicial.id } : {}), ...dados, foto_url: foto } as Partial<Indicador>, { onSuccess: fechar });
    }}>
      <AvatarUpload value={foto} onChange={setFoto} size={96} disabled={salvar.isPending} />
      {campo('nome', 'Nome', { required: true, maxLength: 120, autoComplete: 'off' })}
      <div className="grid gap-4 sm:grid-cols-2">{campo('partido', 'Partido', { maxLength: 60 })}{campo('telefone', 'Telefone', { inputMode: 'tel', maxLength: 30 })}</div>
      {!mais ? <button type="button" onClick={() => setMais(true)} className="vivo-tecla flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] font-semibold"><ChevronDown aria-hidden className="gesto-desce h-5 w-5" />Mais dados (opcional)</button> : (
        <div className="vivo-entra space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">{campo('funcao', 'O que é', { maxLength: 60 })}{campo('cargo', 'Cargo na Câmara', { maxLength: 80, placeholder: 'Ex.: Presidente' })}</div>
          <div className="grid gap-4 sm:grid-cols-2">{campo('email', 'E-mail', { type: 'email', maxLength: 160 })}{campo('nascimento', 'Nascimento', { type: 'date' })}</div>
          {campo('naturalidade', 'Natural de', { maxLength: 120 })}
          <div className="space-y-1.5"><Label htmlFor="ind-biografia" className="text-[15px]">Sobre</Label><Textarea id="ind-biografia" rows={5} className="text-base" value={f.biografia} onChange={(e) => setF({ ...f, biografia: e.target.value })} /></div>
          {campo('link', 'Página oficial', { inputMode: 'url', placeholder: 'https://', 'aria-invalid': linkRuim })}
          {linkRuim && <p role="alert" className="text-destructive">O endereço precisa começar com https://</p>}
        </div>
      )}
      <div className="flex gap-2.5"><Button type="button" variant="outline" className="vivo-tecla h-12 flex-1 text-base" onClick={fechar}>Cancelar</Button><Button type="submit" className="vivo-tecla h-12 flex-1 text-base" disabled={!pronto || salvar.isPending}>{salvar.isPending ? 'Salvando' : 'Salvar'}</Button></div>
    </form>
  );
}
