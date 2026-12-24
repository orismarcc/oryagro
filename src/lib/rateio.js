/**
 * rateio.js — regras puras de divisão de despesas.
 *
 * - Despesa do LOTE dividida entre os membros (sócios) do lote: por padrão em
 *   partes iguais, cada valor editável; cada parte é "pago" ou "pendente".
 * - Compra da PROPRIEDADE distribuída entre lotes: ao digitar a quantidade que
 *   foi para um lote, o valor sai proporcional ao valor cheio da compra.
 * Tudo em centavos inteiros para a soma fechar exatamente com o total.
 */

const cents = (v) => Math.round((Number(v) || 0) * 100);

/** Número digitado (aceita vírgula). Vazio/ inválido → NaN. */
export function numero(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/\s/g, '');
  if (!s) return NaN;
  // "1.234,56" → 1234.56 ; "1234,5" → 1234.5 ; "1234.5" → 1234.5
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  return Number(norm);
}

/**
 * Divide `total` em `n` partes iguais (2 casas). Os centavos que sobram vão
 * para as primeiras partes: 440 / 3 → [146.67, 146.67, 146.66].
 */
export function dividirIgual(total, n) {
  if (!Number.isFinite(Number(total)) || !(n > 0)) return [];
  const t = cents(total);
  const base = Math.floor(t / n);
  const resto = t - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < resto ? 1 : 0)) / 100);
}

/** Valor proporcional: `qtd` de `qtdTotal` custa quanto de `valorTotal`. */
export function valorProporcional(qtd, qtdTotal, valorTotal) {
  const q = numero(qtd), qt = numero(qtdTotal), vt = numero(valorTotal);
  if (!Number.isFinite(q) || !Number.isFinite(qt) || !Number.isFinite(vt) || qt <= 0 || q < 0) return null;
  return Math.round((q / qt) * vt * 100) / 100;
}

/** Soma em centavos (evita 0.1 + 0.2). */
export function somar(valores) {
  return valores.reduce((s, v) => s + cents(numero(v) || 0), 0) / 100;
}

/** Diferença entre o total e a soma das partes (0 = fecha certinho). */
export function diferenca(total, partes) {
  return (cents(numero(total) || 0) - cents(somar(partes))) / 100;
}

/**
 * Linhas iniciais do rateio de uma despesa: todos os membros, partes iguais.
 * `pagadorId` (quem pagou na hora) já entra como "pago"; os demais como
 * "pendente" se houver pagador, senão "pago" (cada um pagou a sua parte).
 */
export function rateioInicial(membros, total, pagadorId = null) {
  const valores = dividirIgual(total, membros.length);
  return membros.map((m, i) => ({
    membroId: m.id,
    nome: m.nome,
    valor: valores[i] ?? 0,
    status: !pagadorId || m.id === pagadorId ? 'pago' : 'pendente',
  }));
}

/**
 * Redistribui o total entre as linhas NÃO editadas à mão, mantendo as
 * editadas. Útil quando o total muda ou alguém ajusta uma parte.
 * Quem está fora da divisão (`incluido: false`) fica com 0.
 */
export function redistribuir(linhas, total, editadas = new Set()) {
  const incluidas = linhas.filter(l => l.incluido !== false);
  const fixas = incluidas.filter(l => editadas.has(l.membroId));
  const livres = incluidas.filter(l => !editadas.has(l.membroId));
  const sobra = Math.max(0, (cents(numero(total) || 0) - cents(somar(fixas.map(l => l.valor)))) / 100);
  const valores = dividirIgual(sobra, livres.length);
  let i = 0;
  return linhas.map(l => {
    if (l.incluido === false) return { ...l, valor: 0 };
    return editadas.has(l.membroId) ? l : { ...l, valor: valores[i++] ?? 0 };
  });
}

/**
 * Tira ou devolve um sócio da divisão e reparte de novo. Quem volta entra como
 * "pendente" se outra pessoa pagou tudo. Se todos os incluídos estavam editados
 * à mão, volta a dividir igual (senão a parte de quem saiu ficaria sem dono).
 * @returns {{ linhas: object[], editadas: Set }}
 */
export function alternarMembro(linhas, membroId, total, editadas = new Set(), pagadorId = null) {
  const novas = linhas.map(l => {
    if (l.membroId !== membroId) return l;
    const incluido = l.incluido === false;
    return { ...l, incluido, status: incluido && pagadorId && pagadorId !== membroId ? 'pendente' : l.status };
  });
  let ed = new Set(editadas);
  ed.delete(membroId);
  if (!novas.some(l => l.incluido !== false && !ed.has(l.membroId))) ed = new Set();
  return { linhas: redistribuir(novas, total, ed), editadas: ed };
}

/**
 * Resumo das pendências: total em aberto por pessoa.
 * `rateios` = [{ membro_id, valor, status, membro: { nome } }]
 */
export function pendenciasPorPessoa(rateios) {
  const m = new Map();
  for (const r of rateios) {
    if (r.status !== 'pendente') continue;
    const k = r.membro_id;
    const cur = m.get(k) || { membroId: k, nome: r.membro?.nome || '—', total: 0, itens: 0 };
    cur.total = (cents(cur.total) + cents(r.valor)) / 100;
    cur.itens += 1;
    m.set(k, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** Só quem divide as despesas (exclui quem tem apenas acesso ao lote). */
export const soSocios = (membros = []) => membros.filter(m => m.participa_rateio !== false);

/**
 * Quem pagou a parte (ainda pendente) de um sócio: os sócios marcados em
 * `coberto_por` (vários = dividiram igual) ou, se ninguém foi marcado, quem
 * pagou a despesa toda. Lista vazia = ninguém pagou ainda.
 */
export function credoresDaParte(r, pagadorId = null) {
  if (r.status !== 'pendente') return [];
  const marcados = (r.coberto_por || []).filter(id => id && id !== r.membro_id);
  if (marcados.length) return marcados;
  return pagadorId && pagadorId !== r.membro_id ? [pagadorId] : [];
}

/**
 * Quem pagou o quê no lote, por sócio:
 *  - parte: o que cabe a ele nas despesas divididas (R$ e % do total);
 *  - pago: parte própria já paga; cobriu: o que pagou no lugar de outros;
 *    desembolso = pago + cobriu (o que de fato saiu do bolso dele);
 *  - pendente: parte própria ainda em aberto; deve: a quem (quando alguém cobriu);
 *  - diferença para a média (positivo = parte maior que a média dos sócios).
 * `rateiosPorDespesa` = { [despesaId]: [{ membro_id, valor, status, coberto_por }] }
 * Despesas sem divisão entram em `semDivisao`.
 * Compra parcelada: pedaço pendente com `vence_em` depois de `hoje` vai para
 * `aVencer` (ainda não é devido — não entra em pendente/deve).
 */
export function resumoPorSocio(despesas = [], rateiosPorDespesa = {}, membros = [], hoje = null) {
  const socios = soSocios(membros);
  const nomes = new Map(membros.map(m => [m.id, m.nome]));
  const nova = (id, nome) => ({ membroId: id, nome, parte: 0, pago: 0, pendente: 0, aVencer: 0, cobriu: 0, deve: new Map(), cobriuDe: new Map() });
  const linhas = new Map(socios.map(m => [m.id, nova(m.id, m.nome)]));
  // sócio removido ou que virou "só acesso": mantém o que ele pagou
  const pegar = (id, nome) => {
    if (!linhas.has(id)) linhas.set(id, nova(id, nome || nomes.get(id) || '—'));
    return linhas.get(id);
  };
  const somaEm = (map, k, v) => map.set(k, (map.get(k) || 0) + v);
  let semDivisao = 0;
  for (const d of despesas) {
    const rs = rateiosPorDespesa[d.id] || [];
    if (!rs.length) { semDivisao += cents(d.valor); continue; }
    for (const r of rs) {
      const l = pegar(r.membro_id, r.membro?.nome);
      const v = cents(r.valor);
      l.parte += v;
      if (r.status !== 'pendente') { l.pago += v; continue; }
      if (r.vence_em && hoje && r.vence_em > hoje) { l.aVencer += v; continue; }
      l.pendente += v;
      const credores = credoresDaParte(r, d.pagador_membro_id);
      const fatias = dividirIgual(v / 100, credores.length);
      credores.forEach((c, i) => {
        const fc = cents(fatias[i]);
        const cred = pegar(c);
        cred.cobriu += fc;
        somaEm(cred.cobriuDe, r.membro_id, fc);
        somaEm(l.deve, c, fc);
      });
    }
  }
  const lista = [...linhas.values()];
  const totalDividido = lista.reduce((s, l) => s + l.parte, 0);
  const media = lista.length ? totalDividido / lista.length : 0;
  const nomeDe = (id) => linhas.get(id)?.nome || nomes.get(id) || '—';
  const paraLista = (map) => [...map.entries()].map(([id, v]) => ({ membroId: id, nome: nomeDe(id), valor: v / 100 }));
  return {
    totalDividido: totalDividido / 100,
    semDivisao: semDivisao / 100,
    socios: lista.map(l => ({
      membroId: l.membroId,
      nome: l.nome,
      parte: l.parte / 100,
      pago: l.pago / 100,
      pendente: l.pendente / 100,
      aVencer: l.aVencer / 100,
      cobriu: l.cobriu / 100,
      desembolso: (l.pago + l.cobriu) / 100,
      deve: paraLista(l.deve),
      cobriuDe: paraLista(l.cobriuDe),
      percentual: totalDividido > 0 ? Math.round((l.parte / totalDividido) * 1000) / 10 : 0,
      diferenca: Math.round(l.parte - media) / 100,
    })),
  };
}

// ── Compra da propriedade dividida entre PESSOAS de lotes diferentes ────────

/** A mesma pessoa aparece como um membro em cada lote: identifica pelo e-mail. */
export const chavePessoa = (m) =>
  (m.email || '').trim().toLowerCase() || m.user_id || (m.nome || '').trim().toLowerCase();

/**
 * Sócios dos lotes escolhidos, sem repetir pessoa:
 * [{ chave, nome, membros: { [loteId]: membroId } }] na ordem em que aparecem.
 */
export function pessoasDosLotes(loteIds = [], membrosPorLote = {}) {
  const porChave = new Map();
  loteIds.forEach(loteId => {
    soSocios(membrosPorLote[loteId] || []).forEach(m => {
      const chave = chavePessoa(m);
      if (!chave) return;
      if (!porChave.has(chave)) porChave.set(chave, { chave, nome: m.nome || m.email || 'Sócio', membros: {} });
      porChave.get(chave).membros[loteId] = m.id;
    });
  });
  return [...porChave.values()];
}

/**
 * Divide `total` em partes iguais entre `pessoas` e leva cada parte para os
 * lotes da pessoa (quem está em 2 lotes tem a parte dividida igual entre eles).
 * O valor de cada lote é a soma das partes que caíram nele.
 * `pagadorChave` = quem pagou a compra: a parte dele fica "pago", as outras
 * "pendente" (sem pagador, todas "pago" — cada um já pagou a sua).
 * Retorna { porPessoa: [{ chave, nome, valor }], porLote: { [loteId]: { valor, linhas, pagadorMembroId } } }.
 */
export function ratearEntrePessoas({ total, pessoas = [], pagadorChave = null, todasPessoas = null }) {
  const partes = dividirIgual(total, pessoas.length);
  const pagador = (todasPessoas || pessoas).find(p => p.chave === pagadorChave) || null;
  const pagadorQualquer = pagador ? Object.values(pagador.membros)[0] : null;
  const porLote = {};
  const porPessoa = pessoas.map((p, i) => {
    const lotes = Object.keys(p.membros);
    const fatias = dividirIgual(partes[i], lotes.length);
    lotes.forEach((loteId, j) => {
      const l = (porLote[loteId] = porLote[loteId] || { valor: 0, linhas: [], pagadorMembroId: null });
      l.valor = (cents(l.valor) + cents(fatias[j])) / 100;
      l.linhas.push({
        membroId: p.membros[loteId], nome: p.nome, valor: fatias[j],
        status: !pagador || pagador.chave === p.chave ? 'pago' : 'pendente',
      });
    });
    return { chave: p.chave, nome: p.nome, valor: partes[i] };
  });
  // Quem pagou: o membro dele no próprio lote; se não for sócio do lote, o de outro lote.
  Object.keys(porLote).forEach(loteId => {
    porLote[loteId].pagadorMembroId = pagador ? (pagador.membros[loteId] || pagadorQualquer) : null;
  });
  return { porPessoa, porLote };
}

/** Partes que ainda vão vencer, somadas por pessoa: [{ nome, total, proxima }] (maior total primeiro). */
export function somarPartesAVencer(partes = []) {
  const m = new Map();
  for (const r of partes) {
    const chave = chavePessoa(r.membro || {}) || r.membro_id;
    const p = m.get(chave) || { nome: r.membro?.nome || '—', centavos: 0, proxima: r.vence_em };
    p.centavos += Math.round((Number(r.valor) || 0) * 100);
    if (r.vence_em < p.proxima) p.proxima = r.vence_em;
    m.set(chave, p);
  }
  return [...m.values()].map(({ nome, centavos, proxima }) => ({ nome, total: centavos / 100, proxima }))
    .sort((a, b) => b.total - a.total);
}
