// Formulários de responsável técnico e da equipe interna.
import { useState } from 'react';
import { AvatarUpload } from '@/components/AvatarUpload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { detectDocType, documentPlaceholder, formatCnpj, formatCpf, formatDocument, onlyDigits, type DocType } from '@/lib/documents';

export interface ResponsibleTechnician {
  id: string;
  name: string;
  cpf: string | null;
  cargo: string | null;
  photo_url?: string | null;
  is_active: boolean;
  created_at: string | null;
}

// ─── Responsável Técnico Form ─────────────────────────────────────────────────

/** Pessoa da equipe interna ou operador que pode virar responsável técnico. */
export interface PessoaEquipe { id: string; name: string; cpf: string | null; cargo: string; avatarUrl: string | null; grupo: 'Equipe interna' | 'Operadores' }

export function TechnicianForm({
  initial,
  onSubmit,
  onCancel,
  isPending,
  equipe = [],
}: {
  initial?: Partial<ResponsibleTechnician>;
  onSubmit: (data: { name: string; cpf: string; cargo: string; photoUrl: string | null }) => void;
  onCancel: () => void;
  isPending?: boolean;
  /** Ao cadastrar: permite puxar nome, CPF, cargo e foto da equipe interna/operadores. */
  equipe?: PessoaEquipe[];
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [cpf, setCpf] = useState(initial?.cpf ?? '');
  const [docType, setDocType] = useState<DocType>(detectDocType(initial?.cpf));
  const [cargo, setCargo] = useState(initial?.cargo ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(initial?.photo_url ?? null);

  const handleDocTypeChange = (type: DocType) => {
    if (type === docType) return;
    setDocType(type);
    const digits = onlyDigits(cpf);
    setCpf(type === 'cnpj' ? formatCnpj(digits) : formatCpf(digits));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ name, cpf, cargo, photoUrl });
  };

  // Puxar os dados de alguém da equipe (dá para ajustar antes de salvar).
  const puxar = (id: string) => {
    const p = equipe.find((x) => x.id === id);
    if (!p) return;
    const digits = onlyDigits(p.cpf || '');
    const tipo: DocType = digits.length === 14 ? 'cnpj' : 'cpf';
    setName((p.name || '').toUpperCase());
    setDocType(tipo);
    setCpf(digits ? (tipo === 'cnpj' ? formatCnpj(digits) : formatCpf(digits)) : '');
    setCargo(p.cargo || '');
    setPhotoUrl(p.avatarUrl || null);
  };
  const grupos = (['Equipe interna', 'Operadores'] as const)
    .map((g) => ({ g, pessoas: equipe.filter((p) => p.grupo === g).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) }))
    .filter((x) => x.pessoas.length > 0);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!initial?.id && grupos.length > 0 && (
        <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
          <Label>Puxar da equipe interna / operadores (opcional)</Label>
          <Select onValueChange={puxar}>
            <SelectTrigger><SelectValue placeholder="Escolha uma pessoa para preencher os dados" /></SelectTrigger>
            <SelectContent>
              {grupos.map(({ g, pessoas }) => (
                <SelectGroup key={g}>
                  <SelectLabel>{g}</SelectLabel>
                  {pessoas.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}{p.cargo ? ` — ${p.cargo}` : ''}</SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">Preenche nome, CPF, cargo e foto — confira e ajuste antes de cadastrar.</p>
        </div>
      )}
      <AvatarUpload value={photoUrl} onChange={setPhotoUrl} />
      <div className="space-y-2">
        <Label htmlFor="tech-name">Nome Completo *</Label>
        <Input
          id="tech-name"
          value={name}
          onChange={(e) => setName(e.target.value.toUpperCase())}
          placeholder="NOME DO RESPONSÁVEL"
          required
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="tech-cpf">{docType === 'cnpj' ? 'CNPJ' : 'CPF'}</Label>
          <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
            {(['cpf', 'cnpj'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleDocTypeChange(t)}
                className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors ${
                  docType === t
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <Input
          id="tech-cpf"
          value={cpf}
          onChange={(e) => setCpf(formatDocument(e.target.value, docType))}
          placeholder={documentPlaceholder(docType)}
          inputMode="numeric"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="tech-cargo">Cargo</Label>
        <Input
          id="tech-cargo"
          value={cargo}
          onChange={(e) => setCargo(e.target.value)}
          placeholder="Ex: Engenheiro Agrônomo, Técnico Agrícola"
        />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Salvando...' : initial?.id ? 'Salvar' : 'Cadastrar'}
        </Button>
      </div>
    </form>
  );
}

// ─── Admin edit form (nome + CPF) ─────────────────────────────────────────────

export const FUNCOES_EQUIPE = ['Secretário de Agricultura', 'Diretor de Campo', 'Supervisor', 'Coordenador', 'Assistente de Campo'];

export function AdminEditForm({
  initial,
  onSubmit,
  onCancel,
  isPending,
  canEditFunction,
}: {
  initial: { name: string; cpf: string | null; avatarUrl?: string | null; jobTitle?: string | null };
  onSubmit: (data: { name: string; cpf: string; avatarUrl: string | null; jobTitle: string | null }) => void;
  onCancel: () => void;
  isPending?: boolean;
  canEditFunction?: boolean;
}) {
  const [name, setName] = useState(initial.name ?? '');
  const [cpf, setCpf] = useState(initial.cpf ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initial.avatarUrl ?? null);
  const [jobTitle, setJobTitle] = useState<string>(initial.jobTitle ?? '');
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit({ name, cpf, avatarUrl, jobTitle: jobTitle || null }); }} className="space-y-4">
      <AvatarUpload value={avatarUrl} onChange={setAvatarUrl} />
      <div className="space-y-2">
        <Label>Função</Label>
        {canEditFunction ? (
          <Select value={jobTitle} onValueChange={setJobTitle}>
            <SelectTrigger><SelectValue placeholder="Selecione a função" /></SelectTrigger>
            <SelectContent>
              {FUNCOES_EQUIPE.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <>
            <Input value={jobTitle || '—'} disabled className="bg-muted" />
            <p className="text-xs text-muted-foreground">Somente Secretário, Diretor de Campo ou Supervisor podem alterar funções.</p>
          </>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="adm-name">Nome Completo</Label>
        <Input id="adm-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="adm-cpf">CPF</Label>
        <Input
          id="adm-cpf"
          value={cpf}
          onChange={(e) => setCpf(formatCpf(e.target.value))}
          placeholder="000.000.000-00"
          inputMode="numeric"
        />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={isPending}>{isPending ? 'Salvando...' : 'Salvar'}</Button>
      </div>
    </form>
  );
}
