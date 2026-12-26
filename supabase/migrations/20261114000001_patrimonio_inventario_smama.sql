-- Patrimônio: campo VALOR ATUAL. A lista de bens importada na época, já aplicada
-- em produção, não fica no repositório.
ALTER TABLE public.patrimony
  ADD COLUMN IF NOT EXISTS current_value numeric(14,2);
ALTER TABLE public.patrimony DROP CONSTRAINT IF EXISTS patrimony_current_value_check;
ALTER TABLE public.patrimony ADD CONSTRAINT patrimony_current_value_check
  CHECK (current_value IS NULL OR current_value >= 0);
