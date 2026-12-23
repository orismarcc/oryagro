/**
 * PropriedadeResumoCard — linha da propriedade no Início: lotes ativos, área e
 * culturas. Toque abre a propriedade com os lotes dela.
 */
import React from 'react';
import { MapPin } from 'lucide-react';
import { CULTURAS } from '../data/culturas';
import { resolveLifecycle } from '../lib/lifecycle';
import LinhaInicio from './inicio/LinhaInicio';

export default function PropriedadeResumoCard({ propriedade, lotes = [], onClick }) {
  const area = Math.round(lotes.reduce((s, l) => s + (parseFloat(l.area_ha) || 0), 0) * 100) / 100;
  const vivos = lotes.filter(l => l.status !== 'concluido');
  const emojis = [...new Set(vivos.map(l => l.cultura_id))].map(id => CULTURAS[id]?.emoji).filter(Boolean).slice(0, 6);
  const prontos = vivos.filter(l => {
    const c = CULTURAS[l.cultura_id];
    try { return c && resolveLifecycle(l, c).prontoParaColheita; } catch { return false; }
  }).length;

  const sub = [
    prontos > 0 && `🌾 ${prontos} para colher`,
    vivos.length ? `${vivos.length} ${vivos.length === 1 ? 'lote ativo' : 'lotes ativos'}` : 'Nenhum lote ativo',
    area > 0 && `${area.toLocaleString('pt-BR')} ha`,
    emojis.join(' '),
  ].filter(Boolean).join(' · ');

  return <LinhaInicio Icon={MapPin} titulo={propriedade.nome} sub={sub} onClick={onClick} className="card" />;
}
