/**
 * Lote único (Fase 3): perene e anual são o mesmo "Lote". Numa cultura perene
 * a safra é só uma informação dentro do lote (safra_numero + safra_inicio):
 * concluir a safra arquiva os números dela e começa a próxima no mesmo lote.
 */
import { CULTURAS } from '../data/culturas';

/** O lote é de cultura perene? (o campo do banco ou, na falta, a cultura) */
export function ehPerene(lote) {
  if (!lote) return false;
  return lote.tipo_cultura === 'perene' || CULTURAS[lote.cultura_id]?.tipoCultura === 'perene';
}

/** Data (AAAA-MM-DD) em que a safra atual começou. */
export function inicioSafra(lote) {
  return lote?.safra_inicio || lote?.data_plantio || null;
}

/**
 * Registros que pertencem à safra atual. Anual: todos. Perene: só os com
 * data >= início da safra (sem data entram, para não sumir dinheiro).
 */
export function daSafraAtual(registros = [], lote, campoData = 'data') {
  if (!ehPerene(lote)) return registros;
  const ini = inicioSafra(lote);
  if (!ini) return registros;
  return registros.filter(r => {
    const d = r?.[campoData];
    return !d || String(d).slice(0, 10) >= ini;
  });
}

/** Campos a gravar no lote para começar a próxima safra. */
export function proximaSafra(lote, hoje) {
  return {
    safra_numero: (Number(lote?.safra_numero) || 1) + 1,
    safra_inicio: hoje,
  };
}
