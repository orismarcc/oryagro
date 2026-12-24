/**
 * "Quanto usar?" (puro): das etapas do guia do lote às doses fáceis de ler —
 * quanto em cada planta (ou em cada bomba) e quanto no lote todo.
 */
import { dataDoItem } from './recomendacao';
import { fontesNoTexto, parseDoseMassa } from './alternativas';

const f = (n, d = 1) => n.toLocaleString('pt-BR', { maximumFractionDigits: d });

/** 0,8 → "0,8 g"; 4400 → "4,4 kg"; serve para g e mL. */
export function textoTotal(qtd, un = 'g') {
  if (!Number.isFinite(qtd)) return '—';
  return qtd >= 1000 ? `${f(qtd / 1000, 2)} ${un === 'g' ? 'kg' : 'L'}` : `${f(qtd, qtd < 10 ? 1 : 0)} ${un}`;
}

const nomeProduto = (txt) => String(txt || '').split(/\s*\(|\s+ou\s+/)[0].trim();

/**
 * Partes da dose: [{ nome, qtd, onde, total }]. Dose em kg/ha vira "por planta"
 * quando se sabe quantas plantas há; faixa ("150 a 300 g") fica escrita como no guia.
 */
export function partesDaDose(item, { plantas = 0, areaHa = 0 } = {}) {
  const dose = String(item.dose || '');
  const calda = dose.match(/^(\d+(?:[.,]\d+)?\s*(?:mL|ml|g))\s*\/\s*(\d+)?\s*L\b(?!.*\+)/);
  if (calda) {
    const litros = Number(calda[2] || 1);
    return [{ nome: null, qtd: calda[1], onde: litros === 1 ? 'em cada litro de água' : `em cada ${litros} litros de água`, total: null }];
  }
  const massa = parseDoseMassa(dose);
  if (massa && !massa.faixa) {
    const porPlanta = massa.base === 'planta';
    const fontes = fontesNoTexto(item.produto);
    const nomes = massa.valores.length === 1 ? [null]
      : fontes.length === massa.valores.length ? fontes.map(x => nomeProduto(x.nome)) : null;
    if (nomes && (porPlanta || (plantas > 0 && areaHa > 0))) {
      return massa.valores.map((v, i) => {
        const g = porPlanta ? v : (v * 1000 * areaHa) / plantas;
        return {
          nome: nomes[i], qtd: textoTotal(g),
          onde: porPlanta ? 'em cada planta' : `em cada planta (${f(v)} kg por hectare)`,
          total: plantas > 0 ? textoTotal(g * plantas) : null,
        };
      });
    }
  }
  return [{ nome: null, qtd: dose, onde: null, total: item.total || null }];
}

const temQuantidade = (i) => /\d/.test(i.dose || '') && i.produto && i.produto !== '—'
  && !/irriga/i.test(`${i.produto} ${i.etapa}`) && i.tipo !== 'manejo' && i.tipo !== 'colheita';

/** A última vez que o mesmo produto foi usado por planta neste lote. */
export function ultimaDose(item, atividades = []) {
  const ids = fontesNoTexto(item.produto).map(x => x.id);
  if (ids.length !== 1) return null;
  const feitas = atividades
    .filter(a => a.status === 'feito' && a.data_execucao && fontesNoTexto(a.produto || a.etapa).some(x => x.id === ids[0] && (x.id !== 'formula' || String(item.produto).includes(x.nome.replace('Formulado ', '')))))
    .map(a => ({ data: a.data_execucao, m: parseDoseMassa(a.dose) }))
    .filter(a => a.m?.base === 'planta' && !a.m.faixa)
    .sort((a, b) => b.data.localeCompare(a.data));
  return feitas[0] ? { qtd: textoTotal(feitas[0].m.valores[0]), data: feitas[0].data } : null;
}

/** Aplicações com dose, a de data mais perto primeiro; série repetida vira um cartão só. */
export function dosesDoLote(rec, atividades = []) {
  if (!rec) return [];
  const vistos = new Map();
  [...rec.recuperar.map(i => ({ ...i, atrasada: true })), ...rec.proximas.map(i => ({ ...i, atrasada: false }))]
    .filter(temQuantidade)
    .sort((a, b) => dataDoItem(a).localeCompare(dataDoItem(b)))
    .forEach(i => {
      const chave = i.serie?.chave ? `${i.serie.chave}|${i.dose}` : `${i.etapa}|${i.dose}`;
      if (vistos.has(chave)) { vistos.get(chave).repete.push(dataDoItem(i)); return; }
      const partes = partesDaDose(i, rec.lote);
      const nomes = partes.map(p => p.nome).filter(Boolean); // dois adubos juntos: o título leva os dois
      vistos.set(chave, {
        chave, produto: nomes.length > 1 ? nomes.map((n, k) => (k ? n.toLowerCase() : n)).join(' e ') : nomeProduto(i.produto), produtoCompleto: i.produto, etapa: i.etapa, forma: i.forma,
        data: dataDoItem(i), atrasada: i.atrasada, repete: [],
        partes, ultima: ultimaDose(i, atividades),
      });
    });
  return [...vistos.values()];
}
