/** Cor fixa por categoria de despesa (a mesma em todos os gráficos). */
const COR_CATEGORIA = {
  'Insumos Agrícolas': 'var(--color-accent-600)',
  'Irrigação': 'var(--color-sky-500)',
  'Mão de Obra': 'var(--color-amber-500)',
  'Máquinas e Equipamentos': 'var(--color-indigo-500)',
  'Infraestrutura': 'var(--color-orange-500)',
  'Logística e Transporte': 'var(--color-teal-500)',
  'Embalagem e Comercialização': 'var(--color-pink-500)',
  'Despesas Operacionais': 'var(--color-purple-500)',
  'Análises e Consultorias': 'var(--color-lime-600)',
  'Financeiro': 'var(--color-red-500)',
  'Compras Gerais': 'var(--color-blue-500)',
  'Pós-Colheita': 'var(--color-yellow-500)',
};

const RESERVA = ['var(--color-rose-500)', 'var(--color-emerald-500)', 'var(--color-neutral-400)'];

export function corCategoria(nome, i = 0) {
  return COR_CATEGORIA[nome] || RESERVA[i % RESERVA.length];
}

/** Tom mais claro da mesma cor (subcategorias). */
export function tom(cor, pct) {
  return `color-mix(in srgb, ${cor} ${pct}%, transparent)`;
}
