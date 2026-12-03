import { useEffect, useRef } from 'react';
import { supabase, getUserId } from '../lib/supabase';
import { logDbError } from '../lib/logger';
import { cacheSet, cacheGet } from './useOfflineCache';
import { updateOfflineSafe } from '../lib/outbox';

/**
 * Debounced upsert of simulator config values to Supabase.
 * Falls back silently on error (localStorage is the source of truth locally).
 * Scoped per user: (user_id, cultura_id).
 */
export function useSimuladorSync(culturaId, valores) {
  const timerRef = useRef(null);

  useEffect(() => {
    if (!culturaId || !valores) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      const userId = await getUserId();
      if (!userId) return;
      await supabase
        .from('simulador_configs')
        .upsert(
          { user_id: userId, cultura_id: culturaId, valores, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,cultura_id' },
        );
    }, 1500);
    return () => clearTimeout(timerRef.current);
  }, [culturaId, valores]);
}

/**
 * Load simulator config from Supabase on mount.
 * Returns the remote valores or null if not found / error.
 */
export async function loadSimuladorConfig(culturaId) {
  const userId = await getUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from('simulador_configs')
    .select('valores')
    .eq('user_id', userId)
    .eq('cultura_id', culturaId)
    .single();
  if (error || !data) return null;
  return data.valores;
}

/**
 * Save a plantio record to Supabase. Returns the created row or null.
 */
export async function registrarPlantio(payload) {
  const userId = await getUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from('plantios')
    .insert({ ...payload, user_id: userId })
    .select()
    .single();
  if (error) { logDbError('registrarPlantio', error); return null; }
  return data;
}

/**
 * Ids dos lotes em que o usuário é MEMBRO (sócio) sem ser o dono — ex.: o
 * Samuel no lote de acerola. Entram junto com os lotes próprios nas listagens.
 */
async function idsLotesComoMembro(userId) {
  const { data, error } = await supabase.from('lote_membros').select('plantio_id').eq('user_id', userId);
  if (error) { logDbError('idsLotesComoMembro', error); return []; }
  return [...new Set((data || []).map(r => r.plantio_id))];
}

/** Filtro "meus lotes": os que criei + os em que sou membro. */
function filtroMeusLotes(q, userId, idsMembro) {
  return idsMembro.length
    ? q.or(`user_id.eq.${userId},id.in.(${idsMembro.join(',')})`)
    : q.eq('user_id', userId);
}

/**
 * Load all plantio lots for a specific cultura (only current user's).
 */
export async function loadLotes(culturaId) {
  const userId = await getUserId();
  if (!userId) return [];
  const idsMembro = await idsLotesComoMembro(userId);
  const { data, error } = await filtroMeusLotes(supabase.from('plantios').select('*'), userId, idsMembro)
    .eq('cultura_id', culturaId)
    .order('data_plantio', { ascending: false });
  if (error) logDbError('loadLotes', error);
  return data || [];
}

/**
 * Load recent lots across all cultures (for Dashboard — only current user's).
 */
export async function loadTodosLotes(limit = 8) {
  const userId = await getUserId();
  if (!userId) return [];

  // Offline: return cached data if available
  const cacheKey = `lotes_${userId}_${limit}`;
  if (!navigator.onLine) {
    const cached = cacheGet(cacheKey);
    if (cached) return cached;
  }

  const idsMembro = await idsLotesComoMembro(userId);
  const { data, error } = await filtroMeusLotes(supabase.from('plantios').select('*'), userId, idsMembro)
    .order('data_plantio', { ascending: false })
    .limit(limit);

  if (!error && data) {
    cacheSet(cacheKey, data);
  }
  return data || (cacheGet(cacheKey) ?? []);
}

/** Um lote pelo id (para atualizar a tela depois que o banco mudou algo nele). */
export async function loadLote(id) {
  if (!id) return null;
  const { data, error } = await supabase.from('plantios').select('*').eq('id', id).maybeSingle();
  if (error) { logDbError('loadLote', error); return null; }
  return data;
}

/**
 * Delete a plantio lot by id. Returns true on success.
 */
export async function deleteLote(id) {
  const { error } = await supabase.from('plantios').delete().eq('id', id);
  return !error;
}

/**
 * Update the mudas_feitas field of a lote (nursery progress tracking).
 * Returns the updated row or null.
 */
export async function updateLoteMudas(id, mudas_feitas) {
  const { data, error } = await supabase
    .from('plantios')
    .update({ mudas_feitas })
    .eq('id', id)
    .select()
    .single();
  if (error) { logDbError('updateLoteMudas', error); return null; }
  return data;
}

// ── Propriedades ──────────────────────────────────────────────────────────────

/**
 * Load all properties the current user has access to:
 * - farms they own (user_id = auth.uid())
 * - farms they are a member of (via farm_members)
 * Results are deduplicated and sorted alphabetically.
 */
export async function loadPropriedades() {
  const userId = await getUserId();
  if (!userId) return [];

  // Offline: return cached data if available
  const cacheKey = `propriedades_${userId}`;
  if (!navigator.onLine) {
    const cached = cacheGet(cacheKey);
    if (cached) return cached;
  }

  // Fetch farms where user is a member (RLS already filters to user's memberships)
  const { data, error } = await supabase
    .from('farm_members')
    .select('propriedades(*)')
    .eq('user_id', userId);

  if (error) {
    // Fallback: load only owned farms
    const { data: owned } = await supabase
      .from('propriedades')
      .select('*')
      .eq('user_id', userId)
      .order('nome');
    return owned || (cacheGet(cacheKey) ?? []);
  }

  // Propriedades dos lotes em que o usuário é membro (sócio de um lote só)
  const idsMembro = await idsLotesComoMembro(userId);
  let viaLote = [];
  if (idsMembro.length) {
    const { data: ls } = await supabase.from('plantios').select('propriedades(*)').in('id', idsMembro);
    viaLote = (ls || []).map(r => ({ propriedades: r.propriedades }));
  }

  // Flatten and deduplicate by id (I-14: guard against duplicate memberships)
  const seen = new Set();
  const farms = [...(data || []), ...viaLote]
    .map(row => row.propriedades)
    .filter(p => p && !seen.has(p.id) && seen.add(p.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  cacheSet(cacheKey, farms);
  return farms;
}

/**
 * Create a new property. Returns the created row or null.
 */
export async function createPropriedade({ nome, descricao }) {
  const userId = await getUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from('propriedades')
    .insert({ user_id: userId, nome, descricao: descricao || null })
    .select()
    .single();
  if (error) { logDbError('createPropriedade', error); return null; }
  return data;
}

/**
 * Update an existing property. Returns the updated row or null.
 */
export async function updatePropriedade(id, { nome, descricao }) {
  const { data, error } = await supabase
    .from('propriedades')
    .update({ nome, descricao: descricao || null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) { logDbError('updatePropriedade', error); return null; }
  return data;
}

/**
 * Delete a property and all its lotes (cascade).
 * Order: dados filhos dos lotes → plantios → propriedade.
 * Estoque is FK-cascade-deleted by the DB when the propriedade row is removed.
 */
export async function deletePropriedade(id) {
  const steps = [];
  try {
    // 1. Get all plantio IDs for this property
    const { data: plantiosRows, error: fetchErr } = await supabase
      .from('plantios')
      .select('id')
      .eq('propriedade_id', id);
    if (fetchErr) { logDbError('deletePropriedade:fetchPlantios', fetchErr); return false; }

    const plantioIds = (plantiosRows || []).map(r => r.id);

    if (plantioIds.length > 0) {
      // 2. Delete all child data for each plantio — collect errors.
      // A4-10: cascata estendida para evitar órfãos (FKs eram SET NULL)
      const childDeletes = [
        supabase.from('cronograma_atividades').delete().in('plantio_id', plantioIds),
        supabase.from('mao_obra_registros').delete().in('plantio_id', plantioIds),
        supabase.from('despesas').delete().in('plantio_id', plantioIds),
        supabase.from('estoque_movimentos').delete().in('plantio_id', plantioIds),
        supabase.from('ciclos_historico').delete().in('lote_id', plantioIds),
      ];
      const results = await Promise.all(childDeletes);
      const childErrors = results.filter(r => r.error).map(r => r.error);
      if (childErrors.length > 0) {
        childErrors.forEach(e => logDbError('deletePropriedade:childDelete', e));
        return false;
      }
      steps.push('cronograma_atividades', 'mao_obra_registros',
                 'despesas', 'estoque_movimentos', 'ciclos_historico');

      // Delete venda_parcelas via vendas (FK: venda_parcelas → vendas, not covered by ON DELETE CASCADE)
      const { data: vendasRows, error: vendasErr } = await supabase
        .from('vendas').select('id').in('plantio_id', plantioIds);
      if (vendasErr) { logDbError('deletePropriedade:fetchVendas', vendasErr); return false; }
      const vendaIds = (vendasRows || []).map(r => r.id);
      if (vendaIds.length > 0) {
        const { error: parcelasErr } = await supabase
          .from('venda_parcelas').delete().in('venda_id', vendaIds);
        if (parcelasErr) { logDbError('deletePropriedade:venda_parcelas', parcelasErr); return false; }
      }
      const { error: vendasDelErr } = await supabase
        .from('vendas').delete().in('plantio_id', plantioIds);
      if (vendasDelErr) { logDbError('deletePropriedade:vendas', vendasDelErr); return false; }

      // 3. Delete lotes
      const { error: lotesErr } = await supabase
        .from('plantios').delete().eq('propriedade_id', id);
      if (lotesErr) { logDbError('deletePropriedade:plantios', lotesErr); return false; }
      steps.push('vendas', 'plantios');
    }

    // A4-10: Despesas registradas diretamente na propriedade (sem lote)
    await Promise.all([
      supabase.from('despesas').delete().eq('propriedade_id', id),
    ]);

    // 4. Delete property (estoque cascade-deleted by FK)
    const { error } = await supabase.from('propriedades').delete().eq('id', id);
    if (error) { logDbError('deletePropriedade:propriedade', error); return false; }
    return true;
  } catch (err) {
    logDbError(`deletePropriedade:unexpected (completed steps: ${steps.join(',')})`, err);
    return false;
  }
}

/**
 * Delete a single lote and all its related data (registros, despesas, vendas…).
 * Returns true on success.
 */
export async function deleteLoteCompleto(id) {
  const steps = [];
  try {
    // Delete all child tables in parallel (safe: none depend on each other).
    // A4-09: cascata estendida para evitar órfãos (FKs eram SET NULL)
    const childDeletes = [
      supabase.from('cronograma_atividades').delete().eq('plantio_id', id),
      supabase.from('mao_obra_registros').delete().eq('plantio_id', id),
      supabase.from('despesas').delete().eq('plantio_id', id),
      supabase.from('estoque_movimentos').delete().eq('plantio_id', id),
      supabase.from('ciclos_historico').delete().eq('lote_id', id),
    ];
    const results = await Promise.all(childDeletes);
    const childErrors = results.filter(r => r.error).map(r => r.error);
    if (childErrors.length > 0) {
      childErrors.forEach(e => logDbError('deleteLoteCompleto:childDelete', e));
      return false;
    }
    steps.push('cronograma_atividades', 'mao_obra_registros',
               'despesas', 'estoque_movimentos', 'ciclos_historico');

    // Delete venda_parcelas antes das vendas (FK cascade não cobre esse caso)
    const { data: vendasRows, error: vendasErr } = await supabase
      .from('vendas').select('id').eq('plantio_id', id);
    if (vendasErr) { logDbError('deleteLoteCompleto:fetchVendas', vendasErr); return false; }
    const vendaIds = (vendasRows || []).map(r => r.id);
    if (vendaIds.length > 0) {
      const { error: parcelasErr } = await supabase
        .from('venda_parcelas').delete().in('venda_id', vendaIds);
      if (parcelasErr) { logDbError('deleteLoteCompleto:venda_parcelas', parcelasErr); return false; }
    }
    const { error: vendasDelErr } = await supabase
      .from('vendas').delete().eq('plantio_id', id);
    if (vendasDelErr) { logDbError('deleteLoteCompleto:vendas', vendasDelErr); return false; }
    steps.push('vendas');

    // Finally delete the lote itself
    const { error } = await supabase.from('plantios').delete().eq('id', id);
    if (error) { logDbError('deleteLoteCompleto:plantio', error); return false; }
    return true;
  } catch (err) {
    logDbError(`deleteLoteCompleto:unexpected (completed steps: ${steps.join(',')})`, err);
    return false;
  }
}

/**
 * Load all plantios belonging to a specific property.
 * Works for both owners and members (RLS handles access control).
 */
export async function loadLotesByPropriedade(propriedadeId) {
  if (!propriedadeId) return [];
  const { data, error } = await supabase
    .from('plantios')
    .select('*')
    .eq('propriedade_id', propriedadeId)
    .order('data_plantio', { ascending: false });
  if (error) logDbError('loadLotesByPropriedade', error);
  return data || [];
}

/**
 * Count lotes per property accessible to the current user.
 * Returns an object: { [propriedadeId]: count }
 */
export async function countLotesByPropriedade() {
  const userId = await getUserId();
  if (!userId) return {};
  // Query via farm_members to get all accessible farm IDs, then count lotes
  const { data: memberships } = await supabase
    .from('farm_members')
    .select('farm_id')
    .eq('user_id', userId);
  if (!memberships || memberships.length === 0) return {};
  const farmIds = memberships.map(m => m.farm_id);
  const { data, error } = await supabase
    .from('plantios')
    .select('propriedade_id')
    .in('propriedade_id', farmIds);
  if (error) logDbError('countLotesByPropriedade', error);
  if (!data) return {};
  return data.reduce((acc, row) => {
    acc[row.propriedade_id] = (acc[row.propriedade_id] || 0) + 1;
    return acc;
  }, {});
}

// ── Geometria e irrigação do lote ─────────────────────────────────────────────

/**
 * Atualiza a geometria/localização de um lote (#7).
 * @param {string} id
 * @param {{latitude?:number, longitude?:number, geojson?:any, area_gps_ha?:number, area_ha?:number}} geo
 */
export async function updateLoteGeo(id, geo) {
  const payload = { updated_at: new Date().toISOString() };
  ['latitude', 'longitude', 'geojson', 'area_gps_ha', 'area_ha'].forEach(k => {
    if (geo[k] !== undefined) payload[k] = geo[k];
  });
  // Offline-safe: geometria capturada no campo (caminhando o perímetro) não pode
  // se perder por falta de sinal — enfileira e sincroniza quando reconectar.
  const { row, queued, error } = await updateOfflineSafe('plantios', id, payload);
  if (error) { logDbError('updateLoteGeo', error); throw error; }
  return { ...(row || { id, ...payload }), _queued: queued };
}

/** Campos que a tela "Editar lote" pode alterar. */
export const CAMPOS_EDITAVEIS_LOTE = [
  'nome', 'data_plantio', 'safra_inicio', 'area_ha', 'comprimento_m', 'largura_m',
  'espacamento_linhas', 'espacamento_plantas', 'espacamento_fileira_dupla', 'total_plantas',
  'metodo_propagacao', 'tipo_solo', 'analise_solo', 'observacoes', 'estacas',
];

/**
 * Edita os dados cadastrais de um lote já criado (nome, datas, área,
 * espaçamento, plantas, propagação, solo, observações). Offline-safe.
 */
export async function atualizarLote(id, dados) {
  const payload = { updated_at: new Date().toISOString() };
  CAMPOS_EDITAVEIS_LOTE.forEach(k => { if (dados[k] !== undefined) payload[k] = dados[k]; });
  const { row, queued, error } = await updateOfflineSafe('plantios', id, payload);
  if (error) { logDbError('atualizarLote', error); throw error; }
  return { ...(row || { id, ...payload }), _queued: queued };
}

/**
 * Atualiza o sistema de irrigação instalado num lote/safra (plantios).
 * Usado por todos os lotes (perenes e anuais).
 */
export async function updatePlantioIrrigacao(id, kit) {
  const payload = { updated_at: new Date().toISOString() };
  ['irrigacao_tipo', 'irrigacao_taxa_mm_h', 'irrigacao_vazao_emissor_lh',
   'irrigacao_area_emissor_m2', 'irrigacao_eficiencia'].forEach(k => {
    if (kit[k] !== undefined) payload[k] = kit[k];
  });
  const { row, error } = await updateOfflineSafe('plantios', id, payload);
  if (error) { logDbError('updatePlantioIrrigacao', error); throw error; }
  return row || { id, ...payload };
}

/**
 * Atualiza a localização (lat/lon) de uma propriedade — base para o clima (#8).
 */
export async function updatePropriedadeLocal(id, { latitude, longitude }) {
  const { row, error } = await updateOfflineSafe('propriedades', id, {
    latitude, longitude, updated_at: new Date().toISOString(),
  });
  if (error) { logDbError('updatePropriedadeLocal', error); throw error; }
  return row || { id, latitude, longitude };
}

