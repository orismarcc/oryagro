import { supabase, getUserId } from '../lib/supabase';
import { logDbError } from '../lib/logger';
import { tirarComprasMae } from '../lib/despesasCategoria';
import { insertOfflineSafe } from '../lib/outbox';
import { upsertInsumo, addMovimento, loadEstoque } from './useGestao';
import { qtdNaUnidadeDoEstoque } from './useAtividades';

// ── Category definitions ─────────────────────────────────────────────────────

export const CATEGORIAS_DESPESA = [
  {
    label: 'Insumos Agrícolas',
    subcategorias: ['Fertilizantes', 'Defensivos', 'Sementes/Mudas', 'Corretivos', 'Calcário', 'Adubo', 'Outros insumos'],
  },
  {
    label: 'Irrigação',
    subcategorias: ['Energia elétrica', 'Manutenção do sistema', 'Água', 'Peças e reposição'],
  },
  {
    label: 'Mão de Obra',
    subcategorias: ['Diarista', 'Mensalista', 'Empreitada', 'Serviços especializados'],
  },
  {
    label: 'Máquinas e Equipamentos',
    subcategorias: ['Aluguel de máquina', 'Combustível', 'Manutenção', 'Depreciação', 'Aquisição'],
  },
  {
    label: 'Infraestrutura',
    subcategorias: ['Construção', 'Reforma', 'Estufa', 'Cercamento', 'Outros'],
  },
  {
    label: 'Logística e Transporte',
    subcategorias: ['Frete', 'Combustível (veículo)', 'Pedágio', 'Embalagem transporte'],
  },
  {
    label: 'Embalagem e Comercialização',
    subcategorias: ['Caixas', 'Sacolas', 'Etiquetas', 'Taxas de comercialização', 'Outros'],
  },
  {
    label: 'Despesas Operacionais',
    subcategorias: ['Água', 'Luz', 'Internet', 'Aluguel área', 'Seguros', 'Outros'],
  },
  {
    label: 'Análises e Consultorias',
    subcategorias: ['Análise de solo', 'Análise de água', 'Consultoria agronômica', 'Laudos'],
  },
  {
    label: 'Financeiro',
    subcategorias: ['Juros', 'IOF', 'Tarifas bancárias', 'Amortização de empréstimo'],
  },
  {
    label: 'Compras Gerais',
    subcategorias: ['Ferramentas', 'EPI', 'Material de escritório', 'Outros'],
  },
  {
    label: 'Pós-Colheita',
    subcategorias: ['Armazenagem', 'Classificação', 'Beneficiamento', 'Refrigeração'],
  },
];

export const CATEGORIAS_RECEITA = [
  { label: 'Venda de produção in-natura' },
  { label: 'Produtos processados' },
  { label: 'Venda de mudas e propagação' },
  { label: 'Outras receitas' },
];

// ── Unit-of-measure mapping ───────────────────────────────────────────────────
// Returns the appropriate unit string for a given category + subcategory pair.

const UNIDADE_MAP = {
  'Insumos Agrícolas': {
    default:          'kg',
    'Fertilizantes':  'kg',
    'Defensivos':     'L',
    'Sementes/Mudas': 'un',
    'Corretivos':     'kg',
    'Calcário':       'ton',
    'Adubo':          'kg',
    'Outros insumos': 'un',
  },
  'Irrigação': {
    default:                 'h',
    'Energia elétrica':      'kWh',
    'Água':                  'm³',
    'Manutenção do sistema': 'un',
    'Peças e reposição':     'un',
  },
  'Mão de Obra': {
    default:                   'dia',
    'Diarista':                'dia',
    'Mensalista':              'mês',
    'Empreitada':              'ha',
    'Serviços especializados': 'h',
  },
  'Máquinas e Equipamentos': {
    default:           'h',
    'Combustível':     'L',
    'Aluguel de máquina': 'h',
    'Aquisição':       'un',
    'Manutenção':      'un',
    'Depreciação':     'un',
  },
  'Infraestrutura': {
    default:    'm²',
    'Estufa':   'm²',
    'Cercamento': 'm',
    'Construção': 'm²',
    'Reforma':  'm²',
    'Outros':   'un',
  },
  'Logística e Transporte': {
    default:                'km',
    'Combustível (veículo)':'L',
    'Embalagem transporte': 'un',
    'Pedágio':              'un',
  },
  'Embalagem e Comercialização': {
    default:                    'un',
    'Caixas':                   'un',
    'Sacolas':                  'un',
    'Etiquetas':                'un',
    'Taxas de comercialização': '%',
    'Outros':                   'un',
  },
  'Despesas Operacionais': {
    default:        'un',
    'Energia elétrica': 'kWh',
    'Água':         'm³',
    'Luz':          'kWh',
    'Internet':     'mês',
    'Aluguel área': 'mês',
    'Seguros':      'mês',
    'Outros':       'un',
  },
  'Análises e Consultorias': {
    default:                    'un',
    'Análise de solo':          'un',
    'Análise de água':          'un',
    'Consultoria agronômica':   'h',
    'Laudos':                   'un',
  },
  'Financeiro': {
    default:                      '%',
    'Juros':                      '%',
    'IOF':                        '%',
    'Tarifas bancárias':          'un',
    'Amortização de empréstimo':  'un',
  },
  'Compras Gerais': {
    default:                  'un',
    'Ferramentas':            'un',
    'EPI':                    'un',
    'Material de escritório': 'un',
    'Outros':                 'un',
  },
  'Pós-Colheita': {
    default:          'kg',
    'Armazenagem':    'm³',
    'Classificação':  'kg',
    'Beneficiamento': 'kg',
    'Refrigeração':   'kg',
  },
};

/**
 * Returns the auto unit string for a given categoria + optional subcategoria.
 */
export function getUnidade(categoria, subcategoria) {
  const catMap = UNIDADE_MAP[categoria];
  if (!catMap) return 'un';
  if (subcategoria && catMap[subcategoria]) return catMap[subcategoria];
  return catMap.default ?? 'un';
}


// ── Despesas CRUD ────────────────────────────────────────────────────────────

/**
 * Load all despesas for a specific lote (plantio_id).
 * Returns array sorted by date descending.
 */
export async function loadDespesasByLote(plantioId) {
  if (!plantioId) return [];
  // Sem filtro por user_id: o lote pode ter despesas lançadas por outros membros
  // ou pelo dono da propriedade (o RLS decide quem vê).
  const { data, error } = await supabase
    .from('despesas')
    .select('*')
    .eq('plantio_id', plantioId)
    .order('data', { ascending: false });

  if (error) { logDbError('loadDespesasByLote', error); return []; }
  return data || [];
}

/**
 * Load all despesas for the current user, optionally filtered by propriedade_id.
 */
export async function loadTodasDespesas(propriedadeId = null) {
  const userId = await getUserId();
  if (!userId) return [];

  let q = supabase
    .from('despesas')
    .select('*')
    .eq('user_id', userId)
    .order('data', { ascending: false });

  if (propriedadeId) q = q.eq('propriedade_id', propriedadeId);

  const { data, error } = await q;
  if (error) { logDbError('loadTodasDespesas', error); return []; }
  // Compra da propriedade distribuída entre lotes: conta só os destinos (a
  // "mãe" repete o mesmo dinheiro).
  return tirarComprasMae(data || []);
}

const normNome = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Categorias de despesa que são compra de material de estoque. */
export const CATS_ESTOQUE = ['Insumos Agrícolas', 'Embalagem e Comercialização'];

/**
 * Item do estoque da compra: o escolhido (`insumoId`) ou um já existente com o
 * mesmo nome e unidade na propriedade. null = criar um novo.
 */
export function acharItemEstoque(estoque = [], { insumoId = null, nome, unidade, propriedadeId = null }) {
  if (insumoId) return estoque.find(i => String(i.id) === String(insumoId)) || null;
  return estoque.find(i => normNome(i.nome) === normNome(nome) && normNome(i.unidade) === normNome(unidade)
    && (!propriedadeId || !i.propriedade_id || i.propriedade_id === propriedadeId)) || null;
}

/**
 * Dá entrada de uma compra JÁ GRAVADA no estoque da propriedade: acha o item
 * (nome + unidade) ou cria; a entrada fica ligada à despesa (editar a despesa
 * ajusta o estoque pelo gatilho do banco). Usada pela compra com divisão
 * entre sócios (antes ela não dava entrada nenhuma).
 *
 * @returns {Promise<{ ok: boolean, motivo?: 'unidade'|'insumo'|'movimento', unidadeEstoque?: string }>}
 */
export async function darEntradaCompra({ propriedadeId, nome, quantidade, unidade, valor, data, despesaId, plantioId = null }) {
  const qtd = Number(quantidade);
  if (!(qtd > 0) || !nome?.trim() || !propriedadeId) return { ok: false, motivo: 'insumo' };
  const valorNum = Number(valor) || 0;
  let item = acharItemEstoque(await loadEstoque(propriedadeId), { nome, unidade, propriedadeId });
  let qtdEstoque = qtd;
  if (item) {
    qtdEstoque = qtdNaUnidadeDoEstoque(qtd, unidade, item.unidade);
    if (qtdEstoque == null) return { ok: false, motivo: 'unidade', unidadeEstoque: item.unidade };
  } else {
    item = await upsertInsumo({
      nome: nome.trim(), unidade: unidade || 'un', propriedadeId,
      preco_unitario: valorNum > 0 ? valorNum / qtd : 0,
    });
    if (!item) return { ok: false, motivo: 'insumo' };
  }
  const mov = await addMovimento({
    insumoId: item.id, tipo: 'entrada', quantidade: qtdEstoque,
    observacao: `Compra: ${nome.trim()}`, data, plantioId, despesaId,
    precoUnitarioMovimento: valorNum > 0 ? valorNum / qtdEstoque : null,
  });
  return mov ? { ok: true } : { ok: false, motivo: 'movimento' };
}

/**
 * Registra uma COMPRA/DESPESA — usada pelo Anotar e por Dinheiro, dentro do lote.
 *
 * 1. grava a despesa;
 * 2. se `entradaEstoque`, dá entrada no estoque: usa o item escolhido
 *    (`insumoId`) ou um item já existente com o mesmo nome e unidade — só cria
 *    um novo se não houver (antes cada compra criava um item novo, genérico);
 * 3. o preço unitário da entrada = valor ÷ quantidade (alimenta o preço médio).
 * `notaId`: itens comprados juntos (mesma nota) — ver `registrarNotaCompra` (useRateio).
 * Tudo é offline-safe; saldo, preço médio e mínimo são atualizados no banco.
 *
 * @returns {{ ok: boolean, offline?: boolean, despesaId?: string, motivo?: string }}
 */
export async function registrarCompra({
  plantioId = null, propriedadeId = null, data, categoria, subcategoria, produto,
  descricao, prestador, quantidade, unidade, valor, observacao,
  entradaEstoque = false, insumoId = null, nomeInsumo = null, estoque = [], notaId = null,
}) {
  const userId = await getUserId();
  if (!userId) return { ok: false, motivo: 'sessao' };

  const qtd = parseFloat(String(quantidade ?? '').replace(',', '.'));
  const temQtd = Number.isFinite(qtd) && qtd > 0;
  const valorNum = parseFloat(String(valor ?? '').replace(',', '.')) || 0;

  // Resolve o item do estoque ANTES de gravar, para recusar unidade incompatível.
  let item = null;
  let qtdEstoque = null;
  if (entradaEstoque && temQtd) {
    const nome = (nomeInsumo || produto || subcategoria || categoria || '').trim();
    item = acharItemEstoque(estoque, { insumoId, nome, unidade, propriedadeId });
    if (item) {
      qtdEstoque = qtdNaUnidadeDoEstoque(qtd, unidade, item.unidade);
      if (qtdEstoque == null) return { ok: false, motivo: 'unidade', unidadeEstoque: item.unidade };
    } else {
      if (!propriedadeId) return { ok: false, motivo: 'propriedade' };
      item = { novo: true, nome };
      qtdEstoque = qtd;
    }
  }

  const { row: despesa, queued, error } = await insertOfflineSafe('despesas', {
    user_id:        userId,
    plantio_id:     plantioId     || null,
    propriedade_id: propriedadeId || null,
    categoria,
    subcategoria:   subcategoria  || null,
    produto:        produto       || null,
    descricao:      descricao     || null,
    prestador:      prestador     || null,
    quantidade:     temQtd ? qtd : null,
    unidade:        temQtd ? (unidade || null) : null,
    valor:          valorNum,
    data,
    observacao:     observacao    || null,
    ...(notaId ? { nota_id: notaId } : {}),
  });
  if (error || !despesa) { logDbError('registrarCompra', error); return { ok: false, motivo: 'despesa' }; }

  if (item?.novo) {
    item = await upsertInsumo({
      nome: item.nome, unidade: unidade || 'un', propriedadeId,
      preco_unitario: valorNum > 0 ? valorNum / qtd : 0,
    });
    if (!item) return { ok: true, offline: queued, despesaId: despesa.id, motivo: 'insumo' };  // despesa salva; estoque não
  }
  if (item && qtdEstoque) {
    await addMovimento({
      insumoId:   item.id,
      tipo:       'entrada',
      quantidade: qtdEstoque,
      observacao: `Compra: ${produto || descricao || subcategoria || categoria}`,
      data,
      plantioId,
      despesaId:  despesa.id,
      precoUnitarioMovimento: valorNum > 0 ? valorNum / qtdEstoque : null,
    });
  }
  return { ok: true, offline: queued, despesaId: despesa.id };
}

/**
 * Update an existing despesa record.
 */
export async function updateDespesa(id, updates) {
  const { data, error } = await supabase
    .from('despesas')
    .update({
      categoria:    updates.categoria    ?? undefined,
      subcategoria: updates.subcategoria ?? null,
      produto:      updates.produto      ?? null,
      descricao:    updates.descricao    ?? null,
      prestador:    updates.prestador    ?? null,
      quantidade:   updates.quantidade != null ? parseFloat(updates.quantidade) : null,
      unidade:      updates.unidade      ?? null,
      valor:        updates.valor !== undefined ? parseFloat(updates.valor) || 0 : undefined,
      data:         updates.data         ?? undefined,
      observacao:   updates.observacao   ?? null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) { logDbError('updateDespesa', error); return null; }
  return data;
}

/**
 * Delete a despesa record by id.
 */
export async function deleteDespesa(id) {
  const { error } = await supabase
    .from('despesas')
    .delete()
    .eq('id', id);

  if (error) { logDbError('deleteDespesa', error); return false; }
  return true;
}
