/** Compradores: textos, busca, jeito de pagar e lista de cobranças. Tudo puro (sem banco). */

const soDigitos = (v, max) => String(v || '').replace(/\D/g, '').slice(0, max);
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export const TIPOS = [
  { id: 'varejo', texto: 'Varejo' },
  { id: 'atacado', texto: 'Atacado' },
  { id: 'pnae', texto: 'Merenda (PNAE)' },
  { id: 'outros', texto: 'Outro' },
];
export const nomeTipo = (tipo) => TIPOS.find(t => t.id === tipo)?.texto || '';

export function formatarDocumento(raw, tipo) {
  if (tipo === 'cnpj') {
    return soDigitos(raw, 14)
      .replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2}\.\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{2}\.\d{3}\.\d{3})(\d)/, '$1/$2').replace(/(\/\d{4})(\d)/, '$1-$2');
  }
  return soDigitos(raw, 11)
    .replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
}

export function formatarTelefone(raw) {
  const d = soDigitos(raw, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  const corte = d.length === 11 ? 7 : 6; // celular tem um número a mais que o fixo
  return `(${d.slice(0, 2)}) ${d.length > corte ? `${d.slice(2, corte)}-${d.slice(corte)}` : d.slice(2)}`;
}

/** Endereço para ligar; null se o número está incompleto. */
export function linkLigar(telefone) {
  const d = soDigitos(telefone, 11);
  return d.length >= 10 ? `tel:+55${d}` : null;
}

export function iniciais(nome) {
  const p = String(nome || '').split(/\s+/).filter(s => s.length > 2 || /^[A-ZÀ-Ý]/.test(s));
  return ((p[0]?.[0] || '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

/** Procura no nome, na cidade e no tipo, sem ligar para acento. */
export function casaBusca(comprador, busca) {
  const alvo = semAcento(`${comprador.nome} ${comprador.cidade || ''} ${nomeTipo(comprador.tipo)}`);
  return semAcento(busca).split(/\s+/).every(p => alvo.includes(p));
}

const emDias = (iso) => { const [a, m, d] = String(iso).split('T')[0].split('-').map(Number); return Date.UTC(a, m - 1, d) / 86_400_000; };
export const diasEntre = (de, ate) => emDias(ate) - emDias(de);

export function textoVencimento(vencimento, hoje) {
  const d = diasEntre(hoje, vencimento);
  if (d === 0) return 'Vence hoje';
  if (d === 1) return 'Vence amanhã';
  if (d === -1) return 'Venceu ontem';
  return d > 0 ? `Vence em ${d} dias` : `Venceu há ${-d} dias`;
}

/**
 * Jeito de pagar, pelas 5 últimas parcelas pagas. Quem tem conta aberta há
 * mais de 30 dias fica em atraso mesmo sem histórico. null = ainda não dá para dizer.
 */
export function jeitoDePagar({ pagas = [], abertas = [], hoje }) {
  if (abertas.some(p => diasEntre(p.data_vencimento, hoje) > 30)) return { nivel: 'atrasado', texto: 'Atrasado há mais de 30 dias' };
  const ultimas = [...pagas].sort((a, b) => String(b.data_pagamento).localeCompare(String(a.data_pagamento))).slice(0, 5);
  if (!ultimas.length) return null;
  const media = Math.round(ultimas.reduce((s, p) => s + diasEntre(p.data_vencimento, p.data_pagamento), 0) / ultimas.length);
  return media <= 3 ? { nivel: 'bom', texto: 'Paga em dia' } : { nivel: 'atrasa', texto: `Costuma atrasar ${media} dias` };
}

/** Total a receber, quanto já venceu e as contas da mais antiga para a mais nova. */
export function resumirCobrancas(pendentes = [], hoje) {
  const soma = (l) => l.reduce((s, p) => s + (Number(p.valor) || 0), 0);
  const lista = [...pendentes].sort((a, b) => String(a.data_vencimento).localeCompare(String(b.data_vencimento)));
  return { lista, total: soma(lista), vencido: soma(lista.filter(p => p.data_vencimento < hoje)) };
}
