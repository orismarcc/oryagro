-- ════════════════════════════════════════════════════════════════════════════
-- Editar (ou parcelar) uma compra cujo produto já foi usado (23/12/2026).
-- O gatilho desfazia a entrada inteira e a refazia: se parte já tinha saído, o
-- saldo ficava negativo no meio e estoque_insumos_quantidade_nonneg barrava a
-- edição. Agora, no mesmo insumo e mesmo tipo, aplica só a diferença.
-- O "cheio" (quantidade_referencia) também muda só pela diferença: mexer no
-- valor da compra não encolhe mais a referência para o saldo atual.
-- INSERT, DELETE e troca de insumo/tipo continuam como antes.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.tg_estoque_movimentos_saldo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_dif numeric;
begin
  if TG_OP = 'UPDATE' and NEW.insumo_id = OLD.insumo_id and NEW.tipo = OLD.tipo then
    v_dif := NEW.quantidade - OLD.quantidade;
    if v_dif = 0 then return NEW; end if;
    if NEW.tipo = 'entrada' then
      update public.estoque_insumos
         set quantidade = quantidade + v_dif,
             quantidade_referencia = greatest(coalesce(quantidade_referencia, 0) + v_dif, quantidade + v_dif, 0),
             updated_at = now()
       where id = NEW.insumo_id;
    else
      update public.estoque_insumos
         set quantidade = quantidade - v_dif, updated_at = now()
       where id = NEW.insumo_id;
    end if;
    return NEW;
  end if;

  if TG_OP in ('DELETE', 'UPDATE') then
    if OLD.tipo = 'entrada' then
      -- desfaz a compra: o "cheio" de referência também volta
      update public.estoque_insumos
         set quantidade = quantidade - OLD.quantidade,
             quantidade_referencia = greatest(coalesce(quantidade_referencia, 0) - OLD.quantidade, quantidade - OLD.quantidade, 0),
             updated_at = now()
       where id = OLD.insumo_id;
    else
      update public.estoque_insumos
         set quantidade = quantidade + OLD.quantidade, updated_at = now()
       where id = OLD.insumo_id;
    end if;
  end if;
  if TG_OP in ('INSERT', 'UPDATE') then
    if NEW.tipo = 'entrada' then
      update public.estoque_insumos
         set quantidade = quantidade + NEW.quantidade,
             quantidade_referencia = quantidade + NEW.quantidade,  -- nova compra = novo "cheio"
             updated_at = now()
       where id = NEW.insumo_id;
    else
      update public.estoque_insumos
         set quantidade = quantidade - NEW.quantidade, updated_at = now()
       where id = NEW.insumo_id;
    end if;
  end if;
  return coalesce(NEW, OLD);
end $function$;
