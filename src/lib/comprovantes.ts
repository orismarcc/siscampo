/** Comprovantes de pagamento: bucket privado dam-receipts. */
import { supabase } from '@/integrations/supabase/client';
import { otimizarComprovanteDam } from '@/lib/jpegSemMetadados';

const BUCKET = 'dam-receipts';
export const TIPOS_DE_COMPROVANTE = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAXIMO = 10 * 1024 * 1024;

export function erroNoArquivo(f: File): string | null {
  if (!TIPOS_DE_COMPROVANTE.includes(f.type)) return 'Use uma foto (JPG ou PNG) ou um PDF.';
  return f.size > MAXIMO ? 'O arquivo passa de 10 MB. Tire a foto de novo com qualidade menor.' : null;
}

/** Envia e devolve o caminho no bucket. Se falhar, lança: nada deve ser gravado sem o comprovante escolhido. */
export async function enviarComprovante(arquivo: File, pasta: string): Promise<string> {
  const f = await otimizarComprovanteDam(arquivo);
  const caminho = `${pasta}/${Date.now()}.${f.name.split('.').pop() ?? 'pdf'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, f, { upsert: true });
  if (error) throw new Error('O comprovante não foi enviado e nada foi salvo. Confira a internet e tente de novo.');
  return caminho;
}

/** Endereço do comprovante. O da DAM é guardado no atendimento (o celular do operador abre por ele). */
export async function linkDoComprovante(caminho: string, segundos = 600): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(caminho, segundos);
  if (error || !data?.signedUrl) throw new Error('Não foi possível abrir o comprovante. Tente de novo.');
  return data.signedUrl;
}

/** Abre em outra aba. A aba nasce no toque, senão o iPhone bloqueia. */
export async function abrirComprovante(caminho: string): Promise<void> {
  const aba = window.open('', '_blank');
  try {
    const url = await linkDoComprovante(caminho);
    if (aba) aba.location.href = url; else window.location.href = url;
  } catch (e) { aba?.close(); throw e; }
}
