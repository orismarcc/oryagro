/** Convites com nome: criar, cancelar, ver quem já entrou e aceitar. Regras no banco (20261225_convites.sql). */
import { useEffect, useState } from 'react';
import { conviteGuardado, esquecerConvite } from '../lib/convite';
import { supabase } from '../lib/supabase';
import { logDbError } from '../lib/logger';

const rpc = async (nome, args) => {
  const { data, error } = await supabase.rpc(nome, args).then(r => r, error => ({ error }));
  if (error) logDbError(nome, error);
  return { data, erro: error ? error.message || 'falhou' : null };
};

export const criarConvite = (membroId) => rpc('criar_convite', { p_membro: membroId });
export const cancelarConvite = (membroId) => rpc('cancelar_convite', { p_membro: membroId });
export const verConvite = (codigo) => rpc('ver_convite', { p_token: codigo });
export const aceitarConvite = (codigo) => rpc('aceitar_convite', { p_token: codigo });

/** { [membroId]: { entrou, conviteAte } } — null se não deu para ler. */
export async function loadSituacaoMembros(loteIds = []) {
  if (!loteIds.length) return {};
  const { data, erro } = await rpc('situacao_membros', { p_lotes: loteIds });
  if (erro) return null;
  return Object.fromEntries((data || []).map(r => [r.membro_id, { entrou: r.entrou, conviteAte: r.convite_ate }]));
}

/**
 * Convite aberto neste aparelho. `convite`: undefined = lendo, null = não há,
 * senão { situacao, nome, de, lotes } (situacao 'erro' = sem sinal; o código fica guardado).
 */
export function useConviteAberto() {
  const [codigo, setCodigo] = useState(conviteGuardado);
  const [convite, setConvite] = useState(codigo ? undefined : null);
  useEffect(() => {
    if (!codigo) return undefined;
    let cancel = false;
    verConvite(codigo).then(({ data, erro }) => { if (!cancel) setConvite(erro || !data ? { situacao: 'erro' } : data); });
    return () => { cancel = true; };
  }, [codigo]);
  const fechar = (esquecer = true) => { if (esquecer) esquecerConvite(); setCodigo(null); setConvite(null); };
  return { codigo, convite, fechar };
}
