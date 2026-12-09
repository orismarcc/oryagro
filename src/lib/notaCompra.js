/**
 * Compra com vários itens na mesma nota fiscal ("nota").
 *
 * Cada item é uma despesa própria (categoria, quantidade, estoque) e os itens
 * da mesma compra compartilham `despesas.nota_id`. Não existe linha de total:
 * nada é contado em dobro. Funções puras.
 */

const cents = (v) => Math.round((Number(v) || 0) * 100);

/**
 * Reparte a divisão da NOTA (por sócio) entre os itens, na proporção do valor
 * de cada item. Garante: soma das partes de cada item = valor do item, e soma
 * das partes de cada sócio = a parte dele na nota (o último item fecha a conta).
 *
 * @param linhas  [{ membroId, nome, valor, status, incluido, cobertoPor }] (do RateioEditor)
 * @param valores valor de cada item, na ordem
 * @returns uma lista de linhas por item (mesmo formato de `linhas`)
 */
export function ratearItens(linhas = [], valores = []) {
  const ativos = linhas.filter((l) => l.incluido !== false && cents(l.valor) > 0);
  const itensC = valores.map(cents);
  const totalC = itensC.reduce((s, v) => s + v, 0);
  if (!ativos.length || totalC <= 0) return valores.map(() => []);

  const restante = new Map(ativos.map((l) => [l.membroId, cents(l.valor)]));
  return itensC.map((itemC, i) => {
    const ultimo = i === itensC.length - 1;
    let partes;
    if (ultimo) {
      partes = ativos.map((l) => restante.get(l.membroId));
    } else {
      partes = ativos.map((l) => Math.round((cents(l.valor) * itemC) / totalC));
      // arredondamento: o maior ajusta para fechar o valor do item
      const dif = itemC - partes.reduce((s, v) => s + v, 0);
      if (dif) {
        const k = partes.indexOf(Math.max(...partes));
        partes[k] += dif;
      }
    }
    return ativos
      .map((l, k) => {
        restante.set(l.membroId, restante.get(l.membroId) - partes[k]);
        return {
          membroId: l.membroId, nome: l.nome, valor: partes[k] / 100,
          status: l.status, cobertoPor: l.cobertoPor || [],
        };
      })
      .filter((l) => l.valor > 0);
  });
}

/**
 * Junta os itens da mesma nota, mantendo a ordem da lista (a nota aparece onde
 * aparece o primeiro item dela).
 * @returns [{ chave, notaId, itens, total }]
 */
export function agruparPorNota(despesas = []) {
  const grupos = [];
  const porNota = new Map();
  for (const d of despesas) {
    if (!d) continue;
    if (d.nota_id) {
      if (!porNota.has(d.nota_id)) {
        const g = { chave: `nota:${d.nota_id}`, notaId: d.nota_id, itens: [], total: 0 };
        porNota.set(d.nota_id, g);
        grupos.push(g);
      }
      const g = porNota.get(d.nota_id);
      g.itens.push(d);
      g.total += Number(d.valor) || 0;
    } else {
      grupos.push({ chave: `d:${d.id}`, notaId: null, itens: [d], total: Number(d.valor) || 0 });
    }
  }
  return grupos;
}

/**
 * Quanto cada sócio paga na nota inteira (soma dos itens) e o que falta quitar.
 * Compra parcelada: pedaços com `vence_em` depois de `hoje` ficam em `aVencer`
 * (não entram em `pendente` nem em `idsPendentes` — ainda não são devidos).
 * @param rateiosPorDespesa { [despesaId]: [{ id, membro_id, valor, status, membro, parcela, vence_em }] }
 * @returns [{ membroId, nome, valor, pendente, aVencer, idsPendentes, parcelas, pagas }]
 */
export function rateioDaNota(itens = [], rateiosPorDespesa = {}, hoje = null) {
  const m = new Map();
  for (const it of itens) {
    for (const r of rateiosPorDespesa[it.id] || []) {
      if (!m.has(r.membro_id)) {
        m.set(r.membro_id, { membroId: r.membro_id, nome: r.membro?.nome || '—', valor: 0, pendente: 0, aVencer: 0, idsPendentes: [], nums: new Set(), numsAbertos: new Set() });
      }
      const x = m.get(r.membro_id);
      x.valor += Number(r.valor) || 0;
      if (r.parcela != null) x.nums.add(r.parcela);
      if (r.status !== 'pendente') continue;
      if (r.parcela != null) x.numsAbertos.add(r.parcela);
      if (r.vence_em && hoje && r.vence_em > hoje) { x.aVencer += Number(r.valor) || 0; continue; }
      x.pendente += Number(r.valor) || 0;
      x.idsPendentes.push(r.id);
    }
  }
  return [...m.values()].map(({ nums, numsAbertos, ...x }) => ({
    ...x, valor: cents(x.valor) / 100, pendente: cents(x.pendente) / 100, aVencer: cents(x.aVencer) / 100,
    parcelas: nums.size, pagas: nums.size - numsAbertos.size,
  }));
}

/**
 * Pendências do Início: as partes da mesma pessoa na mesma nota viram UMA
 * linha (quitar quita todas). Partes de despesas avulsas ficam como estão.
 * @returns rows no formato de loadPendencias + { ids, nItens }
 */
export function agruparPendencias(rows = []) {
  const out = [];
  const porChave = new Map();
  for (const r of rows) {
    const nota = r.despesa?.nota_id;
    // compra parcelada: as parcelas vencidas da mesma despesa viram uma linha
    const chave = nota ? `${nota}:${r.membro_id}` : r.parcela != null ? `d:${r.despesa_id}:${r.membro_id}` : null;
    if (!chave) { out.push({ ...r, ids: [r.id], nItens: 1, nParcelas: 0 }); continue; }
    if (!porChave.has(chave)) {
      const g = { ...r, id: chave, ids: [], valor: 0, credores: [], despesas: new Set(), parcelas: new Set() };
      porChave.set(chave, g);
      out.push(g);
    }
    const g = porChave.get(chave);
    g.ids.push(r.id);
    g.despesas.add(r.despesa_id ?? r.id);
    if (r.parcela != null) g.parcelas.add(r.parcela);
    g.valor = (cents(g.valor) + cents(r.valor)) / 100;
    for (const c of r.credores || []) if (!g.credores.some((x) => x.id === c.id)) g.credores.push(c);
  }
  return out.map(({ despesas, parcelas, ...g }) => (despesas
    ? { ...g, nItens: despesas.size, nParcelas: parcelas.size }
    : g));
}
