/** Formatos curtos da tela Projeções (texto que cabe no celular). */

export const COR_IN_NATURA = 'var(--color-accent-600)';
export const COR_POLPA = 'var(--color-orange-500)';

export function fmtReais(v) {
  return (Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

export function fmtReaisCurto(v) {
  const n = Number.isFinite(v) ? v : 0;
  if (Math.abs(n) >= 1_000_000) return `R$ ${(n / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (Math.abs(n) >= 1_000) return `R$ ${(n / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return `R$ ${Math.round(n)}`;
}

export function fmtPeso(kg) {
  const n = Number.isFinite(kg) ? kg : 0;
  if (n >= 1000) return `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} t`;
  return `${Math.round(n).toLocaleString('pt-BR')} kg`;
}

export function fmtPreco(v) {
  return (Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function pct(parte, total) {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

/** Quantidade colhida: kg/t, ou frutos quando a cultura vende por fruto. */
export function fmtQtd(q, porFruto) {
  if (!porFruto) return fmtPeso(q);
  const n = Number.isFinite(q) ? q : 0;
  if (n >= 1000) return `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil frutos`;
  return `${Math.round(n).toLocaleString('pt-BR')} frutos`;
}
