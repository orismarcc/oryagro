-- Compra com vários itens na mesma nota fiscal: cada item continua sendo uma
-- despesa (categoria, quantidade, estoque) e os itens da mesma compra
-- compartilham nota_id (gerado no aparelho). Não há linha de total, então
-- nenhuma soma conta a compra em dobro.
ALTER TABLE public.despesas ADD COLUMN IF NOT EXISTS nota_id uuid;
COMMENT ON COLUMN public.despesas.nota_id IS 'Itens comprados juntos (mesma nota/comprovante) compartilham este id.';
CREATE INDEX IF NOT EXISTS idx_despesas_nota_id ON public.despesas (nota_id) WHERE nota_id IS NOT NULL;
