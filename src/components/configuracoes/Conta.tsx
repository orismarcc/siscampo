import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Camera, Check, Eye, EyeOff, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { uploadAvatar } from '@/lib/avatar';
import { removerMetadadosJpeg } from '@/lib/jpegSemMetadados';
import { cn } from '@/lib/utils';

const CAMPO = 'h-12 rounded-xl border-[1.5px] text-base';
const LIMITE = 5 * 1024 * 1024;
const iniciais = (nome: string) => { const p = nome.trim().split(/\s+/).filter(Boolean); return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };

/** A foto do celular pode trazer o lugar onde foi tirada: tira isso, sem mexer na imagem. */
async function semLocal(f: File) {
  const limpa = f.type === 'image/jpeg' ? removerMetadadosJpeg(new Uint8Array(await f.arrayBuffer())) : null;
  return limpa ? new File([limpa], 'foto.jpg', { type: 'image/jpeg' }) : f;
}

/** A foto da pessoa; sem foto, ou se ela não abrir, as iniciais. */
export function Retrato({ nome, foto, className }: { nome: string; foto?: string | null; className?: string }) {
  const [quebrada, setQuebrada] = useState('');
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden bg-primary font-bold text-primary-foreground', className)}>
      {foto && foto !== quebrada ? <img src={foto} alt="" onError={() => setQuebrada(foto)} className="h-full w-full object-cover" /> : <span aria-hidden>{iniciais(nome)}</span>}
    </span>
  );
}

const Erro = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-3 font-semibold text-destructive dark:text-red-300">{children}</p> : null);
const Gravar = ({ espera, children }: { espera: boolean; children: ReactNode }) => <Button type="submit" disabled={espera} className="vivo-tecla h-12 w-full text-base">{espera && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}{children}</Button>;

export function MeusDados({ funcao, pronto }: { funcao: string; pronto: (aviso?: string) => void }) {
  const { profile, updateProfile } = useAuth(), id = useId(), ocupado = useRef(false), arquivo = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState(profile?.name ?? ''), [erro, setErro] = useState(''), [fazendo, setFazendo] = useState<'' | 'nome' | 'foto'>(''), foto = profile?.avatar_url;
  const fazer = async (que: 'nome' | 'foto', f: () => Promise<string | null | undefined>) => {
    if (ocupado.current) return;
    ocupado.current = true; setErro(''); setFazendo(que);
    try { const e = await f(); if (e) setErro(e); } catch { setErro('Não deu certo. Confira a internet e tente de novo.'); } finally { ocupado.current = false; setFazendo(''); }
  };
  const mudarFoto = (url: string | null) => updateProfile({ avatar_url: url }).then((r) => (r.success ? null : 'A foto não foi guardada. Confira a internet e tente de novo.'));
  const enviar = (f?: File) => f && fazer('foto', async () => {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return 'Escolha uma foto em JPG, PNG ou WebP.';
    if (f.size > LIMITE) return 'A foto passa de 5 MB. Escolha uma menor.';
    const url = await uploadAvatar(await semLocal(f));
    return url ? mudarFoto(url) : 'A foto não foi enviada. Confira a internet e tente de novo.';
  });
  const salvar = (e: FormEvent) => {
    e.preventDefault(); const n = nome.trim();
    if (!n) { setErro('Escreva o seu nome.'); return; }
    if (n === profile?.name) { pronto(); return; }
    void fazer('nome', async () => { const r = await updateProfile({ name: n }); if (!r.success) return 'O nome não foi guardado. Confira a internet e tente de novo.'; pronto('Nome atualizado'); });
  };
  return (
    <form onSubmit={salvar} className="space-y-4 pt-1">
      <div className="flex flex-wrap items-center gap-3">
        <Retrato nome={profile?.name ?? ''} foto={foto} className="h-[72px] w-[72px] rounded-[20px] text-2xl" />
        <Button type="button" variant="outline" disabled={!!fazendo} className="vivo-tecla h-12 bg-card text-base" onClick={() => arquivo.current?.click()}>{fazendo === 'foto' ? <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" /> : <Camera aria-hidden className="mr-2 h-5 w-5" />}{foto ? 'Trocar foto' : 'Colocar foto'}</Button>
        {foto && <Button type="button" variant="ghost" disabled={!!fazendo} className="h-12 text-base" onClick={() => void fazer('foto', () => mudarFoto(null))}><Trash2 aria-hidden className="mr-2 h-5 w-5" />Tirar</Button>}
        <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Escolher foto" onChange={(e) => { void enviar(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <div className="space-y-1.5"><label htmlFor={id} className="font-semibold">Nome completo</label><Input id={id} value={nome} maxLength={120} autoComplete="name" onChange={(e) => setNome(e.target.value)} className={CAMPO} /></div>
      <dl className="rounded-xl border-[1.5px]">{[['E-mail', profile?.email], ['Função', funcao]].map(([t, v]) => <div key={t} className="flex flex-wrap justify-between gap-x-4 border-t px-3.5 py-2.5 first:border-t-0"><dt className="text-foreground/75">{t}</dt><dd className="min-w-0 font-semibold [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
      <p className="text-[15px] text-foreground/75">E-mail e função só a equipe interna muda.</p>
      <Erro>{erro}</Erro><Gravar espera={fazendo === 'nome'}>Salvar</Gravar>
    </form>
  );
}

export function TrocarSenha({ pronto }: { pronto: (aviso?: string) => void }) {
  const { profile, updatePassword } = useAuth(), id = useId(), ocupado = useRef(false);
  const [nova, setNova] = useState(''), [outra, setOutra] = useState(''), [ver, setVer] = useState(false), [erro, setErro] = useState(''), [espera, setEspera] = useState(false);
  const tamanho = nova.length >= 6, iguais = !!nova && nova === outra;
  const salvar = async (e: FormEvent) => {
    e.preventDefault(); if (ocupado.current) return;
    if (!tamanho) { setErro('A senha precisa de pelo menos 6 caracteres.'); return; }
    if (!iguais) { setErro('As duas senhas estão diferentes.'); return; }
    ocupado.current = true; setErro(''); setEspera(true);
    try { const r = await updatePassword(nova); if (r.success) pronto('Senha trocada'); else setErro('A senha não foi trocada. Confira a internet e use uma senha diferente da atual.'); }
    finally { ocupado.current = false; setEspera(false); }
  };
  const regra = (ok: boolean, t: string) => <li className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1 font-semibold', ok ? 'bg-primary/10 text-primary' : 'bg-muted')}><Check aria-hidden className={cn('h-4 w-4', !ok && 'opacity-25')} />{t}<span className="sr-only">{ok ? ', certo' : ', falta'}</span></li>;
  return (
    <form onSubmit={salvar} className="space-y-4 pt-1">
      <input type="email" name="username" autoComplete="username" value={profile?.email ?? ''} readOnly hidden />
      {([['Nova senha', nova, setNova, '1'], ['Repita a nova senha', outra, setOutra, '2']] as const).map(([t, v, por, n]) => (
        <div key={n} className="space-y-1.5"><label htmlFor={id + n} className="font-semibold">{t}</label>
          <div className="relative"><Input id={id + n} type={ver ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={v} onChange={(e) => { por(e.target.value); setErro(''); }} className={cn(CAMPO, 'pr-12 [&::-ms-reveal]:hidden')} />
            {n === '1' && <button type="button" aria-label={ver ? 'Esconder a senha' : 'Mostrar a senha'} onClick={() => setVer(!ver)} className="absolute right-0 top-0 grid h-12 w-12 place-items-center">{ver ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>}</div></div>))}
      <ul className="flex flex-wrap gap-2 text-[15px]">{regra(tamanho, '6 caracteres ou mais')}{regra(iguais, 'As duas são iguais')}</ul>
      <Erro>{erro}</Erro><Gravar espera={espera}>Trocar senha</Gravar>
    </form>
  );
}

export function NoCelular({ pwa }: { pwa: ReturnType<typeof usePWAInstall> }) {
  if (pwa.isInstalled) return <p className="flex items-center gap-2 text-base"><Check aria-hidden className="h-5 w-5 text-primary" />O Siscampo já está na tela inicial deste aparelho.</p>;
  return (
    <div className="space-y-4">
      <p>Abre com um toque, sem passar pelo navegador.</p>
      {pwa.canInstall && <Button className="vivo-tecla h-12 w-full text-base" onClick={() => void pwa.install()}>Colocar na tela inicial</Button>}
      <div><h3 className="mb-2 font-bold">{pwa.canInstall ? 'Se o botão não funcionar' : 'Como fazer'}</h3>
        <dl className="rounded-xl border-[1.5px]">{[['Android', 'No Chrome, toque nos três pontos e em "Adicionar à tela inicial".'], ['iPhone', 'No Safari, toque em Compartilhar e em "Adicionar à Tela de Início".']].map(([t, v]) => <div key={t} className="flex gap-3 border-t px-3.5 py-3 first:border-t-0"><dt className="w-20 shrink-0 font-bold">{t}</dt><dd>{v}</dd></div>)}</dl></div>
    </div>
  );
}
