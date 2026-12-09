/**
 * compensacao.js — saldo LÍQUIDO entre dois sócios (regra pura, sem banco).
 *
 * Se Ori deve R$ 56,35 a Orismar e Orismar deve R$ 30,00 a Ori, o que vale é
 * "Ori deve R$ 26,35 a Orismar". Nada é gravado para exibir isso: o saldo é
 * recalculado a cada carga a partir das partes pendentes, então editar ou
 * excluir uma despesa nunca deixa o saldo errado. Gravado é só o ACERTO
 * (RPC `acertar_pendencias`), que quita todas as partes do par de uma vez.
 *
 * A mesma pessoa é um membro diferente em cada lote: junta por `chavePessoa`.
 * Fica FORA da compensação (segue como pendência comum):
 *  - parte sem credor (ninguém pagou ainda) ou com vários credores
 *    (coberto_por com 2+ pessoas) — quitar só um pedaço exigiria partir a parte;
 *  - parte cujo credor é a própria pessoa (membro dela em outro lote).
 *
 * `rows` = pendências de `loadPendencias`: { id, membro_id, valor, status,
 *   membro: { nome, email, user_id }, credores: [{ id, nome, email, user_id }], despesa }
 */
import { chavePessoa } from './rateio';

const cents = (v) => Math.round((Number(v) || 0) * 100);

export function compensarPendencias(rows = []) {
  const pares = new Map();
  const outras = [];
  for (const r of rows) {
    if (r.status && r.status !== 'pendente') continue;
    const cred = r.credores || [];
    const kDev = chavePessoa(r.membro || {});
    const kCred = cred.length === 1 ? chavePessoa(cred[0]) : '';
    if (cred.length !== 1 || !kDev || !kCred || kDev === kCred) { outras.push(r); continue; }
    const [k1, k2] = [kDev, kCred].sort();
    const chave = `${k1}|${k2}`;
    if (!pares.has(chave)) {
      pares.set(chave, {
        chave,
        pessoas: { [k1]: null, [k2]: null },
        deve: { [k1]: 0, [k2]: 0 },     // centavos que cada lado deve ao outro
        partes: { [k1]: [], [k2]: [] }, // partes em que cada lado é o devedor
      });
    }
    const p = pares.get(chave);
    p.pessoas[kDev] = p.pessoas[kDev] || r.membro?.nome || '—';
    p.pessoas[kCred] = p.pessoas[kCred] || cred[0].nome || '—';
    p.deve[kDev] += cents(r.valor);
    p.partes[kDev].push(r);
  }

  const lista = [...pares.values()].map(p => {
    const [a, b] = Object.keys(p.deve);
    // quem deve mais é o devedor do saldo (empate: quites)
    const [dev, cred] = p.deve[a] >= p.deve[b] ? [a, b] : [b, a];
    const todas = [...p.partes[dev], ...p.partes[cred]];
    return {
      chave: p.chave,
      devedor: { chave: dev, nome: p.pessoas[dev] },
      credor: { chave: cred, nome: p.pessoas[cred] },
      valor: (p.deve[dev] - p.deve[cred]) / 100,  // o que o devedor paga para zerar
      bruto: p.deve[dev] / 100,                   // o que ele devia sem compensar
      descontado: p.deve[cred] / 100,             // o que o credor devia a ele
      partesDevedor: p.partes[dev],
      partesCredor: p.partes[cred],
      ids: todas.map(r => r.id),
      nPartes: todas.length,
    };
  }).sort((x, y) => y.valor - x.valor);

  return { pares: lista, outras };
}

/**
 * Total em aberto por pessoa já compensado (o que de fato cada um tem a pagar):
 * saldo líquido dos pares + pendências que ficaram fora da compensação.
 * [{ nome, total }] do maior para o menor; quem está quite não aparece.
 */
export function totalLiquidoPorPessoa({ pares = [], outras = [] }) {
  const m = new Map();
  const somar = (chave, nome, v) => {
    if (!(v > 0)) return;
    const cur = m.get(chave) || { nome, total: 0 };
    cur.total += v;
    m.set(chave, cur);
  };
  pares.forEach(p => somar(p.devedor.chave, p.devedor.nome, cents(p.valor)));
  outras.forEach(r => somar(chavePessoa(r.membro || {}) || r.membro_id, r.membro?.nome || '—', cents(r.valor)));
  return [...m.values()].map(x => ({ nome: x.nome, total: x.total / 100 })).sort((a, b) => b.total - a.total);
}
