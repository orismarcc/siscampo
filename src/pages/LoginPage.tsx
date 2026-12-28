import { BotaoAjuda } from '@/components/Ajuda';
import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Destaque, DestaqueTraco } from '@/components/vivo';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { z } from 'zod';
import siscampoLogo from '@/assets/siscampo-logo.svg';

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
});

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [clockWarn, setClockWarn] = useState<string | null>(null);
  const [recusa, setRecusa] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const { login } = useAuth();

  // Aviso de relógio do aparelho (aditivo): só aparece se o AuthContext detectou
  // diferença grande de horário — a causa clássica de "cai pro login em segundos".
  useEffect(() => {
    try { setClockWarn(sessionStorage.getItem('authClockWarn')); } catch { /* ignore */ }
  }, []);
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setRecusa('');
    
    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach(err => {
        if (err.path[0]) fieldErrors[err.path[0] as string] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }
    
    setIsLoading(true);
    const loginResult = await login(email, password);
    
    if (loginResult.success) {
      toast({ title: 'Login realizado com sucesso!' });
      navigate('/');
    } else {
      const translatedError = loginResult.error?.includes('Invalid login credentials')
        ? 'Email ou senha incorretos'
        : loginResult.error?.includes('Email not confirmed')
        ? 'Email não confirmado. Verifique sua caixa de entrada.'
        : loginResult.error || 'Erro desconhecido';
      setRecusa(translatedError);
    }
    
    setIsLoading(false);
  };

  const campo = 'mt-1.5 h-[52px] rounded-xl border-[1.5px] text-base';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 pb-8 pt-20">
      <BotaoAjuda className="fixed right-4 top-4 bg-card text-primary hover:bg-muted" />
      <main className="w-full max-w-[420px]">
        <Destaque className="!pb-6 !pt-6">
          <div className="flex items-center gap-3.5">
            <img src={siscampoLogo} alt="Logo do Siscampo" className="h-[68px] w-[68px] shrink-0" />
            <div>
              <h1 className="text-3xl font-bold leading-tight tracking-tight">Siscampo</h1>
              <p className="text-muted-foreground">Secretaria de Agricultura</p>
            </div>
          </div>
          <DestaqueTraco />
          {clockWarn && (
            <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              ⚠ {clockWarn}
            </div>
          )}
          <form onSubmit={handleLogin}>
            <Label htmlFor="login-email" className="mt-3 block text-base font-semibold">E-mail</Label>
            <Input id="login-email" type="email" autoComplete="username" value={email} required placeholder="seu@email.com"
              onChange={(e) => { setEmail(e.target.value); setRecusa(''); }} className={`${campo} ${errors.email ? 'border-destructive' : ''}`} />
            {errors.email && <p role="alert" className="mt-1 text-sm text-destructive">{errors.email}</p>}
            <Label htmlFor="login-password" className="mt-3.5 block text-base font-semibold">Senha</Label>
            <div className="relative">
              <Input id="login-password" type={verSenha ? 'text' : 'password'} autoComplete="current-password" value={password} required placeholder="••••••••"
                autoCapitalize="none" spellCheck={false} onChange={(e) => { setPassword(e.target.value); setRecusa(''); }} className={`${campo} pr-24 ${errors.password ? 'border-destructive' : ''}`} />
              <button type="button" onClick={() => setVerSenha((v) => !v)} aria-controls="login-password"
                className="absolute right-1 top-[10px] h-11 rounded-lg px-3 text-sm font-semibold text-primary">
                {verSenha ? 'Esconder' : 'Mostrar'}
              </button>
            </div>
            {errors.password && <p role="alert" className="mt-1 text-sm text-destructive">{errors.password}</p>}
            {recusa && <p role="alert" className="mt-3.5 rounded-xl border-[1.5px] border-destructive/40 bg-destructive/10 px-3 py-2.5 font-semibold">{recusa}</p>}
            <Button type="submit" className="vivo-tecla mt-5 h-14 w-full rounded-xl text-lg" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
              {isLoading ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </Destaque>
        <Link to="/transparencia" className="vivo-tecla mt-4 flex min-h-[52px] items-center justify-center gap-1 rounded-xl border-[1.5px] bg-card px-4 text-base font-semibold text-primary">
          Painel de transparência<ChevronRight aria-hidden className="h-5 w-5" />
        </Link>
      </main>
    </div>
  );
}
