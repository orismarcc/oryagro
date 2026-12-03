import React, { useState, useEffect } from 'react';
import { useCurvasProducao } from '../hooks/useCurvasProducao';
import { motion, AnimatePresence } from 'framer-motion';
import { CULTURAS } from '../data/culturas';
import { exportarRelatorioPDF } from '../lib/pdfExport';
import { gerarPdfCreditoAgricola } from '../lib/pdfCreditoAgricola';
import { loadTodosLotes } from '../hooks/useSupabaseSync';
import { loadColheitas } from '../hooks/useProducaoRegistros';
import { loadTodasVendas, loadCiclosHistorico } from '../hooks/useGestao';
import { parseCicloDias } from '../lib/lifecycle';
import { logDbError } from '../lib/logger';
import { estimateKgAnual } from '../constants/cropYields';
import { can, FARM_ACTIONS } from '../lib/permissions';
import { formatDate, formatDateShort, getCultura, safeResolveLifecycle, fmtBRL, getRampFactor } from './analyse/utils';
import { StatCard, SectionLabel, Card } from './analyse/ui';
import CalcNote from './CalcNote';
import BenchmarkingCiclosCard from './analyse/BenchmarkingCiclosCard';
import ProjecaoReceitaCard from './analyse/ProjecaoReceitaCard';
import ProjecaoKgCard from './analyse/ProjecaoKgCard';
import {
  BarChart2,
  Sprout,
  TrendingUp,
  Leaf,
  CheckCircle2,
  CalendarDays,
  MapPin,
  Clock,
  Activity,
  DollarSign,
  FileDown,
  X,
  ChevronDown,
} from 'lucide-react';

/* ─── helpers e primitivos visuais → extraídos para ./analyse/shared ─────── */

/* ─── Distribuição por Cultura ────────────────────────────── */

function DistribuicaoCard({ lotes }) {
  const grouped = {};

  lotes.forEach((lote) => {
    const c = getCultura(lote.cultura_id);
    if (!c) return;
    if (!grouped[c.id]) grouped[c.id] = { cultura: c, count: 0, plantas: 0 };
    grouped[c.id].count += 1;
    grouped[c.id].plantas += lote.total_plantas || 0;
  });

  const entries = Object.values(grouped).sort((a, b) => b.plantas - a.plantas);
  const maxPlantas = entries.reduce((m, e) => Math.max(m, e.plantas), 1);

  if (entries.length === 0) return null;

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <Leaf size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Distribuição por Cultura</span>
      </div>
      <div className="px-4 py-3 flex flex-col gap-3">
        {entries.map(({ cultura, count, plantas }) => {
          const pct = Math.round((plantas / maxPlantas) * 100);
          return (
            <div key={cultura.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-[15px]">{cultura.emoji}</span>
                  <span className="text-[12px] font-semibold text-gray-700">{cultura.nome}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-gray-400">
                    {count} {count === 1 ? 'lote' : 'lotes'}
                  </span>
                  <span className="text-[11px] font-bold text-gray-600">
                    {plantas.toLocaleString('pt-BR')} pl.
                  </span>
                </div>
              </div>
              <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: cultura.cor }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.7, ease: 'easeOut' }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ─── Status dos Lotes ────────────────────────────────────── */

function StatusCard({ lotes }) {
  const now = Date.now();
  const em30dias = now + 30 * 86_400_000;

  let ativos = 0;
  let proxColheita30d = 0;

  lotes.forEach((lote) => {
    const cultura = getCultura(lote.cultura_id);
    const lc = cultura ? safeResolveLifecycle(lote, cultura) : null;

    if (lc !== null) {
      if (lc.prontoParaColheita) {
        ativos += 1; // already counted as active but ready
      } else {
        ativos += 1;
        const dataProd = lc.dataPrimeiraProducao;
        if (dataProd && dataProd.getTime() <= em30dias) {
          proxColheita30d += 1;
        }
      }
    } else {
      ativos += 1;
    }
  });

  const total = ativos;
  const pctProx = total > 0 ? Math.round((proxColheita30d / total) * 100) : 0;
  const pctAtivos = 100 - pctProx;

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <TrendingUp size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Status dos Lotes</span>
      </div>
      <div className="px-4 py-4 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex w-full h-4 rounded-full overflow-hidden bg-gray-100">
            {ativos > 0 && (
              <motion.div
                className="h-full bg-blue-400"
                initial={{ width: 0 }}
                animate={{ width: `${pctAtivos}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              />
            )}
            {proxColheita30d > 0 && (
              <motion.div
                className="h-full bg-emerald-400"
                initial={{ width: 0 }}
                animate={{ width: `${pctProx}%` }}
                transition={{ duration: 0.7, ease: 'easeOut', delay: 0.1 }}
              />
            )}
          </div>
          <div className="flex justify-between text-[10px] text-gray-400">
            <span>Ativos {pctAtivos}%</span>
            <span>Próx. colheita {pctProx}%</span>
          </div>
        </div>

        <div className="flex gap-3">
          <div className="flex-1 flex items-center gap-2 bg-blue-50 rounded-xl px-3 py-2">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-400 flex-shrink-0" />
            <div className="flex flex-col">
              <span className="text-[10px] text-blue-600/70 font-medium">Ativos</span>
              <span className="text-[18px] font-bold text-blue-600 leading-tight">{ativos}</span>
            </div>
          </div>
          <div className="flex-1 flex items-center gap-2 bg-emerald-50 rounded-xl px-3 py-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 flex-shrink-0" />
            <div className="flex flex-col">
              <span className="text-[10px] text-emerald-600/70 font-medium">Próx. Colheita (30d)</span>
              <span className="text-[18px] font-bold text-emerald-600 leading-tight">{proxColheita30d}</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ─── Próximas Colheitas ──────────────────────────────────── */

function ProximasColheitasCard({ lotes }) {
  const now = Date.now();
  const em6meses = now + 180 * 86_400_000;

  const rows = [];

  lotes.forEach((lote) => {
    const cultura = getCultura(lote.cultura_id);
    if (!cultura) return;
    const lc = safeResolveLifecycle(lote, cultura);
    if (!lc) return;

    // Show lotes: already past or within 6 months ahead
    const prodTs = lc.dataPrimeiraProducao ? lc.dataPrimeiraProducao.getTime() : null;
    if (prodTs === null) return;

    if (lc.prontoParaColheita) {
      rows.push({ lote, cultura, lc, prodTs, emAndamento: true });
    } else if (prodTs <= em6meses) {
      rows.push({ lote, cultura, lc, prodTs, emAndamento: false });
    }
  });

  // Sort: already in progress first, then soonest
  rows.sort((a, b) => {
    if (a.emAndamento && !b.emAndamento) return -1;
    if (!a.emAndamento && b.emAndamento) return 1;
    return a.prodTs - b.prodTs;
  });

  const top5 = rows.slice(0, 5);

  if (top5.length === 0) return null;

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <CalendarDays size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Próximas Colheitas</span>
      </div>
      <div className="divide-y divide-gray-50">
        {top5.map(({ lote, cultura, lc, emAndamento }) => {
          const diasRestantes = lc.diasParaColheita;
          const dataBR = formatDateShort(lc.dataPrimeiraProducao);

          let etiqueta;
          if (emAndamento) {
            etiqueta = (
              <span className="flex-shrink-0 text-[10px] font-bold text-amber-600 bg-amber-50 rounded-full px-2 py-0.5">
                ⚠️ Em andamento
              </span>
            );
          } else if (diasRestantes <= 30) {
            etiqueta = (
              <span className="flex-shrink-0 text-[10px] font-bold text-emerald-600 bg-emerald-50 rounded-full px-2 py-0.5">
                em {diasRestantes}d
              </span>
            );
          } else {
            etiqueta = (
              <span className="flex-shrink-0 text-[10px] font-medium text-gray-400 bg-gray-50 rounded-full px-2 py-0.5">
                {dataBR}
              </span>
            );
          }

          return (
            <div key={lote.id} className="flex items-center gap-3 px-4 py-3">
              <span className="text-[18px] leading-none flex-shrink-0">{cultura.emoji}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-bold text-gray-800 truncate">{lote.nome}</p>
                <p className="text-[10px] text-gray-400">{cultura.nome}</p>
              </div>
              {etiqueta}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ─── Indicadores de Campo ────────────────────────────────── */

function IndicadoresCampoCard({ lotes, allLotes }) {
  const totalPlantas = lotes.reduce((s, l) => s + (l.total_plantas || 0), 0);
  const areaTotal = lotes.reduce((s, l) => s + (l.area_ha || 0), 0);

  const finalizados = allLotes.filter(
    (l) => l.status === 'colhido' || l.status === 'perdido' || l.status === 'cancelado'
  ).length;

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <Activity size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Indicadores de Campo</span>
      </div>
      <div className="px-4 pt-2">
        <CalcNote>
          <li>Totais e contagens dos lotes ativos filtrados.</li>
          <li>Total de plantas e área somam todos os lotes; "Finalizados" = ciclos já concluídos.</li>
        </CalcNote>
      </div>
      <div className="px-4 py-3 grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-0.5 bg-green-50 rounded-xl px-3 py-2">
          <span className="text-[10px] text-green-700/60 font-medium">Total de Plantas</span>
          <span className="text-[16px] font-bold text-green-700 leading-tight">
            {totalPlantas.toLocaleString('pt-BR')}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 bg-teal-50 rounded-xl px-3 py-2">
          <span className="text-[10px] text-teal-700/60 font-medium">Área Cultivada</span>
          <span className="text-[16px] font-bold text-teal-700 leading-tight">
            {areaTotal.toFixed(2)} ha
          </span>
        </div>
        <div className="flex flex-col gap-0.5 bg-blue-50 rounded-xl px-3 py-2">
          <span className="text-[10px] text-blue-700/60 font-medium">Lotes Ativos</span>
          <span className="text-[16px] font-bold text-blue-700 leading-tight">{lotes.length}</span>
        </div>
        <div className="flex flex-col gap-0.5 bg-gray-50 rounded-xl px-3 py-2">
          <span className="text-[10px] text-gray-500/80 font-medium">Finalizados</span>
          <span className="text-[16px] font-bold text-gray-500 leading-tight">{finalizados}</span>
        </div>
      </div>
    </Card>
  );
}

/* ─── Resumo por Propriedade ──────────────────────────────── */

function ResumoPorPropriedadeCard({ lotes, propriedades }) {
  const hasPropriedade = lotes.some((l) => l.propriedade_id != null);
  if (!hasPropriedade) return null;

  const grouped = {};
  lotes.forEach((lote) => {
    const pid = lote.propriedade_id ?? '__sem_prop__';
    if (!grouped[pid]) grouped[pid] = { count: 0, plantas: 0 };
    grouped[pid].count += 1;
    grouped[pid].plantas += lote.total_plantas || 0;
  });

  const getPropriedadeNome = (pid) => {
    if (pid === '__sem_prop__') return 'Sem propriedade';
    const prop = propriedades.find((p) => String(p.id) === String(pid));
    return prop ? prop.nome : `Propriedade ${pid}`;
  };

  const entries = Object.entries(grouped).sort((a, b) => b[1].count - a[1].count);

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <MapPin size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Resumo por Propriedade</span>
      </div>
      <div className="divide-y divide-gray-50">
        {entries.map(([pid, { count, plantas }]) => (
          <div key={pid} className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-400 flex-shrink-0" />
              <span className="text-[12px] font-semibold text-gray-700 truncate max-w-[160px]">
                {getPropriedadeNome(pid)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] text-gray-400">
                {plantas.toLocaleString('pt-BR')} pl.
              </span>
              <span className="text-[11px] font-bold text-gray-600">
                {count} {count === 1 ? 'lote' : 'lotes'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ─── Histórico de Lotes ──────────────────────────────────── */

function HistoricoList({ lotes }) {
  const sorted = [...lotes].sort(
    (a, b) => new Date(b.data_plantio) - new Date(a.data_plantio)
  );

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <CalendarDays size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Histórico de Lotes</span>
        <span className="ml-auto text-[10px] text-gray-400">{lotes.length} lotes</span>
      </div>
      <div className="divide-y divide-gray-50">
        {sorted.map((lote) => {
          const cultura = getCultura(lote.cultura_id);
          const cor = cultura?.cor || '#888';
          const emoji = cultura?.emoji || '🌱';

          // Use resolveLifecycle for correct progress/ready state
          const lc = cultura ? safeResolveLifecycle(lote, cultura) : null;
          const pronto = lc ? lc.prontoParaColheita : false;
          const pct = lc ? lc.progresso : 0;
          const diasDecorridos = lc ? lc.diasDecorridos : 0;
          const diasPrimeiraProducao = lc ? lc.diasPrimeiraProducao : parseCicloDias(cultura?.ciclo);

          return (
            <div
              key={lote.id}
              className="flex gap-3 px-4 py-3 items-start"
              style={{ borderLeft: `3px solid ${cor}` }}
            >
              <span className="text-[20px] leading-none mt-0.5 flex-shrink-0">{emoji}</span>

              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-gray-800 truncate">{lote.nome}</p>
                    <p className="text-[10px] text-gray-400">
                      {cultura?.nome || '—'} · {formatDate(lote.data_plantio)}
                    </p>
                  </div>
                  {pronto ? (
                    <span className="flex-shrink-0 flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 rounded-full px-2 py-0.5">
                      <CheckCircle2 size={9} />
                      Pronto ✓
                    </span>
                  ) : (
                    <span className="flex-shrink-0 text-[10px] font-bold text-blue-500 bg-blue-50 rounded-full px-2 py-0.5">
                      Ativo
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, backgroundColor: pronto ? '#10b981' : cor }}
                    />
                  </div>
                  <span className="text-[10px] text-gray-400 flex-shrink-0">
                    {diasDecorridos}d / {diasPrimeiraProducao}d
                  </span>
                </div>

                <p className="text-[10px] text-gray-400">
                  {(lote.total_plantas || 0).toLocaleString('pt-BR')} plantas
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ─── Safras Anteriores ───────────────────────────────────── */

function SafrasAnterioresCard({ lotes }) {
  const colhidos = lotes.filter((l) => l.status === 'colhido');
  if (colhidos.length === 0) return null;

  const sorted = [...colhidos].sort(
    (a, b) => new Date(b.data_plantio) - new Date(a.data_plantio)
  );

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <Clock size={14} className="text-gray-400" />
        <span className="text-[13px] font-bold text-gray-600">Safras Anteriores</span>
        <span className="ml-auto text-[10px] text-gray-400">{colhidos.length} colhidos</span>
      </div>
      <div className="divide-y divide-gray-50">
        {sorted.map((lote) => {
          const cultura = getCultura(lote.cultura_id);
          const cor = cultura?.cor || '#aaa';
          const emoji = cultura?.emoji || '🌱';

          return (
            <div
              key={lote.id}
              className="flex items-center gap-3 px-4 py-3"
              style={{ borderLeft: `3px solid ${cor}` }}
            >
              <span className="text-[18px] leading-none flex-shrink-0">{emoji}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-bold text-gray-600 truncate">{lote.nome}</p>
                <p className="text-[10px] text-gray-400">
                  {cultura?.nome || '—'} · Plantio: {formatDate(lote.data_plantio)}
                </p>
              </div>
              <span className="flex-shrink-0 text-[10px] font-bold text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">
                Finalizado
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ─── Helpers: produção e receita estimada ────────────────── */

/**
 * Returns { qtdKg, receita } for a lote based on its cultura's venda config.
 * Calculations: campo = producaoKgPorHa × area_ha; canteiro = producaoBase (or per m²)
 */
function calcProducaoLote(lote, cultura) {
  const venda = cultura?.venda;
  if (!venda) return { qtdKg: 0, receita: 0 };
  const sobr = (venda.sobrevivencia || 90) / 100;
  const preco = venda.precoUnitario || 0;

  if (venda.producaoKgPorHa) {
    const area = parseFloat(lote.area_ha) || 1;
    const qtdKg = venda.producaoKgPorHa * area * sobr;
    return { qtdKg, receita: qtdKg * preco };
  }
  if (venda.producaoKgPorM2) {
    const area = (parseFloat(lote.comprimento_m) || 20) * (parseFloat(lote.largura_m) || 1.6);
    const qtdKg = venda.producaoKgPorM2 * area * sobr;
    return { qtdKg, receita: qtdKg * preco };
  }
  if (venda.producaoKgPorCorte) {
    const qtdKg = venda.producaoKgPorCorte * sobr;
    return { qtdKg, receita: qtdKg * (venda.macosPorKg || 1) * preco };
  }
  if (venda.producaoBase) {
    const qtdKg = venda.producaoBase * sobr;
    return { qtdKg, receita: qtdKg * preco };
  }
  // Fallback: plantas × preço
  const plantas = (lote.total_plantas || 0) * sobr;
  return { qtdKg: plantas, receita: plantas * preco };
}

/* fmtBRL, monthKey, monthLabel → extraídos para ./analyse/utils */

/* ─── Production ramp-up curves by cultura type ──────────── */

/**
 * Returns annual production factor (0.0–1.0) for year N from planting.
 * Uses curvas_producao table (loaded via useCurvasProducao hook / singleton cache).
 * Falls back to hardcoded values if the cache is not yet populated.
 */
/* getRampFactor → ./analyse/utils */

/* ─── Projeção de Receita Anual (bar chart) ──────────────── */

/* ProjecaoReceitaCard → ./analyse/ProjecaoReceitaCard */

/* ─── Projeção de Produção Anual (kg) ────────────────────── */

/* ProjecaoKgCard → ./analyse/ProjecaoKgCard */

/* ─── Projeção de Produção por Cultura ────────────────────── */

function ProjecaoProducaoCard({ lotes }) {
  const rows = [];
  lotes.forEach(lote => {
    const cultura = getCultura(lote.cultura_id);
    if (!cultura) return;
    const lc = safeResolveLifecycle(lote, cultura);
    const { qtdKg, receita } = calcProducaoLote(lote, cultura);
    if (receita === 0) return;
    const harvestDate = lc?.dataPrimeiraProducao;
    rows.push({ lote, cultura, qtdKg, receita, harvestDate, lc });
  });

  rows.sort((a, b) => {
    const ta = a.harvestDate?.getTime() ?? Infinity;
    const tb = b.harvestDate?.getTime() ?? Infinity;
    return ta - tb;
  });

  if (rows.length === 0) return null;

  const totalReceita = rows.reduce((s, r) => s + r.receita, 0);

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-gray-50">
        <TrendingUp size={14} className="text-green-500" />
        <span className="text-[13px] font-bold text-gray-700">Produção Estimada por Lote</span>
        <span className="ml-auto text-[10px] text-gray-400">{fmtBRL(totalReceita)}</span>
      </div>
      <div className="px-4 pt-2">
        <CalcNote>
          <li>Receita estimada por lote = produção (kg) × preço/kg da cultura.</li>
          <li>Produção usa nº de plantas/área × rendimento × curva de produção do ano.</li>
          <li>Receita bruta projetada (não desconta custos).</li>
        </CalcNote>
      </div>
      <div className="divide-y divide-gray-50">
        {rows.map(({ lote, cultura, qtdKg, receita, harvestDate, lc }) => {
          const pct = totalReceita > 0 ? (receita / totalReceita) * 100 : 0;
          const venda = cultura.venda;
          const isCampo = cultura.tipo === 'campo';
          const unidadeDisplay = venda?.unidade || 'kg';
          const diasRestantes = lc?.diasParaColheita;
          const pronto = lc?.prontoParaColheita;

          return (
            <div key={lote.id} className="px-4 py-3">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[15px] leading-none">{cultura.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-bold text-gray-800 truncate">{lote.nome}</p>
                  <p className="text-[10px] text-gray-400">
                    {cultura.nome}
                    {isCampo && lote.area_ha ? ` · ${parseFloat(lote.area_ha).toFixed(2)} ha` : ''}
                    {' · '}{Math.round(qtdKg).toLocaleString('pt-BR')} {unidadeDisplay}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[12px] font-bold text-green-700">{fmtBRL(receita)}</p>
                  {pronto ? (
                    <span className="text-[9px] font-bold text-amber-600 bg-amber-50 rounded-full px-1.5 py-0.5">
                      ⚠️ colher
                    </span>
                  ) : harvestDate ? (
                    <span className="text-[9px] text-gray-400">
                      {diasRestantes != null && diasRestantes <= 60
                        ? `em ${diasRestantes}d`
                        : String(harvestDate.getFullYear())}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: cultura.cor }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.7, ease: 'easeOut' }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ─── Empty state ─────────────────────────────────────────── */

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center px-6">
      <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center">
        <Sprout size={28} className="text-green-400" />
      </div>
      <p className="text-[14px] font-bold text-gray-700">Nenhum lote cadastrado</p>
      <p className="text-[12px] text-gray-400 leading-relaxed">
        Crie seu primeiro lote no Dashboard para visualizar as análises de produção.
      </p>
    </div>
  );
}

/* ─── Loading spinner ─────────────────────────────────────── */

function Spinner() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24">
      <div className="w-8 h-8 border-2 border-green-200 border-t-green-500 rounded-full animate-spin" />
      <p className="text-[12px] text-gray-400">Carregando análises…</p>
    </div>
  );
}

/* ─── Main component ──────────────────────────────────────── */

// ── Abas da Análise ───────────────────────────────────────────────────────────
const ABAS_ANALISE = [
  { key: 'financeiro', label: 'Projeções', Icon: TrendingUp },
  { key: 'operacao',   label: 'Operação',   Icon: Sprout },
  { key: 'historico',  label: 'Histórico',  Icon: Clock },
];

function AbaBar({ ativa, onChange }) {
  return (
    <div className="flex gap-1 rounded-xl p-1 mt-3" style={{ background: 'rgba(0,0,0,0.14)' }}>
      {ABAS_ANALISE.map(({ key, label, Icon }) => {
        const isActive = ativa === key;
        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            className="relative flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-bold transition-colors"
            style={{ color: isActive ? 'hsl(156 64% 31%)' : 'rgba(255,255,255,0.7)' }}
          >
            {isActive && (
              <motion.span
                layoutId="aba-analise-pill"
                className="absolute inset-0 rounded-lg"
                style={{ background: 'rgba(255,255,255,0.95)' }}
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative flex items-center gap-1.5"><Icon size={13} /> {label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Card colapsável com cabeçalho animado. Lembra o estado aberto/fechado.
function CollapsibleCard({ label, delay = 0, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-1 mb-2"
        aria-expanded={open}
      >
        <span className="text-[10px] font-bold uppercase tracking-widest text-green-700/60">{label}</span>
        <ChevronDown
          size={14}
          className="text-gray-400"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            style={{ overflow: 'hidden' }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function AnalysePage({ userName, propriedades = [], userRole = null }) {
  // Popula o cache singleton de curvas_producao para que getRampFactor use dados do BD
  useCurvasProducao();

  const [lotes, setLotes] = useState([]);
  const [eventosColheita, setEventosColheita] = useState([]);
  const [todasVendas, setTodasVendas] = useState([]);
  const [ciclosHistorico, setCiclosHistorico] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [selectedLoteId, setSelectedLoteId] = useState(null); // null = all
  const [abaAnalise, setAbaAnalise] = useState('financeiro');
  const [showCreditoModal, setShowCreditoModal] = useState(false);
  const [produtorForm, setProdutorForm] = useState({ nome: '', cpf: '', telefone: '', municipio: '', estado: 'MT' });
  const [gerandoCredito, setGerandoCredito] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([loadTodosLotes(500), loadColheitas(), loadTodasVendas(), loadCiclosHistorico()])
      .then(([data, eventos, vendas, ciclos]) => {
        if (!cancelled) {
          setLotes(Array.isArray(data) ? data : []);
          setEventosColheita(Array.isArray(eventos) ? eventos : []);
          setTodasVendas(Array.isArray(vendas) ? vendas : []);
          setCiclosHistorico(Array.isArray(ciclos) ? ciclos : []);
          setLoading(false);
        }
      })
      .catch((err) => {
        logDbError('AnalysePage.load', err);
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const handleExportPDF = async () => {
    setExportingPDF(true);
    try {
      await exportarRelatorioPDF(lotes, eventosColheita, todasVendas);
    } finally {
      setExportingPDF(false);
    }
  };

  const handleGerarCreditoPDF = async () => {
    setGerandoCredito(true);
    try {
      gerarPdfCreditoAgricola({
        produtor: produtorForm,
        ciclos: ciclosHistorico,
        lotes,
        propriedades,
      });
      setShowCreditoModal(false);
    } catch (e) {
      logDbError('gerarCreditoPDF', e);
    } finally {
      setGerandoCredito(false);
    }
  };

  /* Derived stats — only active lotes */
  const lotesAtivos = lotes.filter((l) => l.status === 'ativo');
  const lotesFiltrados = selectedLoteId
    ? lotesAtivos.filter((l) => String(l.id) === selectedLoteId)
    : lotesAtivos;


  // 10C: block technicians from the Analysis page
  if (userRole !== null && !can(userRole, FARM_ACTIONS.VIEW_ANALYSIS)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-8 text-center">
        <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center">
          <BarChart2 size={28} className="text-gray-300" />
        </div>
        <p className="text-[15px] font-bold text-gray-600">Acesso restrito</p>
        <p className="text-[13px] text-gray-400 leading-relaxed">
          A página de análises está disponível apenas para administradores da propriedade.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* ── Hero header ── */}
      <div className="gradient-hero text-white px-4 pb-6 flex flex-col gap-4" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        {/* Top bar — pr-24 para não sobrepor os botões flutuantes à direita */}
        <div className="flex items-center justify-between pr-24">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart2 size={18} className="opacity-80 flex-shrink-0" />
            <div className="min-w-0">
              <h1 className="text-[16px] font-bold leading-tight">Análise de Produção</h1>
              {userName && (
                <p className="text-[10px] text-white/60 leading-none mt-0.5 truncate">{userName}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {can(userRole ?? 'admin', FARM_ACTIONS.EXPORT_PDF) && (
              <button
                onClick={handleExportPDF}
                disabled={exportingPDF || lotes.length === 0}
                className="flex items-center gap-1.5 text-[11px] text-white/70 hover:text-white transition-colors bg-white/10 rounded-lg px-3 py-1.5 disabled:opacity-40"
              >
                <FileDown size={12} />
                {exportingPDF ? 'Gerando…' : 'PDF'}
              </button>
            )}
            <button
              onClick={() => setShowCreditoModal(true)}
              disabled={lotes.length === 0}
              className="flex items-center gap-1.5 text-[11px] text-white/70 hover:text-white transition-colors bg-white/10 rounded-lg px-3 py-1.5 disabled:opacity-40"
              title="Gerar comprovante para crédito rural"
            >
              <FileDown size={12} />
              Crédito
            </button>
          </div>
        </div>

        {/* KPI cards — 4 in a 2×2 grid */}
        {(() => {
          const currentYear = new Date().getFullYear();
          // Compute prod/revenue estimates for current year
          let kgAnoAtual = 0;
          let receitaAnoAtual = 0;
          const yearsToCheck = Array.from({ length: 7 }, (_, i) => currentYear - 1 + i);
          lotesFiltrados.forEach(l => {
            const c = getCultura(l.cultura_id);
            if (!c) return;
            const plantYear = new Date(l.data_plantio + 'T12:00:00').getFullYear();
            yearsToCheck.forEach(yr => {
              const factor = getRampFactor(c.id, yr - plantYear);
              const { kg } = estimateKgAnual(l, c.id, factor);
              const priceKg = c.venda?.precoUnitario ?? 3.5;
              if (yr === currentYear) {
                kgAnoAtual += kg;
                receitaAnoAtual += kg * priceKg;
              }
            });
          });
          const areaFilt = lotesFiltrados.reduce((s, l) => s + (l.area_ha || 0), 0);
          return (
            <div className="grid grid-cols-2 gap-2">
              <StatCard icon={TrendingUp} label="Área Cultivada" value={`${areaFilt.toFixed(1)} ha`} accent="#86efac" />
              <StatCard icon={Leaf} label="Lotes Ativos" value={lotesFiltrados.length} />
              <StatCard icon={Sprout} label={`Prod. ${currentYear} (kg)`} value={kgAnoAtual > 0 ? `${(kgAnoAtual / 1000).toFixed(1)}t` : '—'} accent="#fde68a" />
              <StatCard icon={DollarSign} label={`Receita ${currentYear}`} value={receitaAnoAtual > 0 ? `R$${Math.round(receitaAnoAtual / 1000)}k` : '—'} accent="#86efac" />
            </div>
          );
        })()}

        {/* Per-lot filter pills */}
        {lotesAtivos.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
            <button
              onClick={() => setSelectedLoteId(null)}
              className="flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all"
              style={!selectedLoteId
                ? { background: 'rgba(255,255,255,0.9)', color: 'hsl(156 64% 31%)' }
                : { background: 'rgba(255,255,255,0.20)', color: 'rgba(255,255,255,0.75)' }}
            >
              Todos
            </button>
            {lotesAtivos.map((l) => {
              const c = getCultura(l.cultura_id);
              const isActive = selectedLoteId === String(l.id);
              return (
                <button
                  key={l.id}
                  onClick={() => setSelectedLoteId(isActive ? null : String(l.id))}
                  className="flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all"
                  style={isActive
                    ? { background: 'rgba(255,255,255,0.9)', color: c?.cor || 'hsl(156 64% 31%)' }
                    : { background: 'rgba(255,255,255,0.18)', color: 'rgba(255,255,255,0.75)' }}
                >
                  {c?.emoji && <span>{c.emoji}</span>}
                  <span className="truncate max-w-[80px]">{l.nome}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* ── Abas ── */}
        {!loading && lotes.length > 0 && (
          <AbaBar ativa={abaAnalise} onChange={setAbaAnalise} />
        )}
      </div>

      {/* ── Content ── */}
      <div className="px-4 pt-5 pb-6 flex flex-col gap-5 flex-1">
        {loading ? (
          <Spinner />
        ) : lotes.length === 0 ? (
          <EmptyState />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={abaAnalise}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.22 }}
              className="flex flex-col gap-5"
            >
            {abaAnalise === 'financeiro' && (
              <>
                <CollapsibleCard label="Projeção Financeira" delay={0}>
                  <ProjecaoReceitaCard lotes={lotesFiltrados} eventosColheita={eventosColheita} />
                </CollapsibleCard>
                <CollapsibleCard label="Produção em kg/ano" delay={0.04}>
                  <ProjecaoKgCard lotes={lotesFiltrados} eventosColheita={eventosColheita} allLotes={lotes} />
                </CollapsibleCard>
                <CollapsibleCard label="Receita por Lote" delay={0.06}>
                  <ProjecaoProducaoCard lotes={lotesFiltrados} />
                </CollapsibleCard>
              </>
            )}

            {abaAnalise === 'operacao' && (
              <>
                <CollapsibleCard label="Distribuição" delay={0}>
                  <DistribuicaoCard lotes={lotesFiltrados} />
                </CollapsibleCard>
                <CollapsibleCard label="Status" delay={0.04}>
                  <StatusCard lotes={lotesFiltrados} />
                </CollapsibleCard>
                <CollapsibleCard label="Próximas Colheitas" delay={0.06}>
                  <ProximasColheitasCard lotes={lotesFiltrados} />
                </CollapsibleCard>
                <CollapsibleCard label="Indicadores de Campo" delay={0.08}>
                  <IndicadoresCampoCard lotes={lotesFiltrados} allLotes={lotes} />
                </CollapsibleCard>
                {(propriedades.length > 0 || lotesAtivos.some((l) => l.propriedade_id != null)) && (
                  <CollapsibleCard label="Por Propriedade" delay={0.1}>
                    <ResumoPorPropriedadeCard lotes={lotesFiltrados} propriedades={propriedades} />
                  </CollapsibleCard>
                )}
              </>
            )}

            {abaAnalise === 'historico' && (
              <>
                <CollapsibleCard label="Desempenho por Ciclo" delay={0}>
                  <BenchmarkingCiclosCard ciclosHistorico={ciclosHistorico} lotesAtivos={lotesAtivos} />
                </CollapsibleCard>
                <CollapsibleCard label="Histórico de Lotes" delay={0.04}>
                  <HistoricoList lotes={lotesFiltrados} />
                </CollapsibleCard>
                <CollapsibleCard label="Safras Anteriores" delay={0.06}>
                  <SafrasAnterioresCard lotes={lotes} />
                </CollapsibleCard>
              </>
            )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* ── Modal: Relatório de Crédito Agrícola ─────────────────────────── */}
      <AnimatePresence>
        {showCreditoModal && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <div className="absolute inset-0 bg-black/50" onClick={() => setShowCreditoModal(false)} />
            <motion.div
              className="relative bg-background rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[92svh] flex flex-col overflow-hidden shadow-2xl"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              transition={{ type: 'spring', damping: 22, stiffness: 280 }}
            >
              {/* Header */}
              <div className="px-6 pt-6 pb-4 border-b border-border flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[16px] font-bold text-foreground">Relatório para Crédito Rural</h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Gera PDF profissional para financeiras (PRONAF, BB, Sicredi etc.)
                    </p>
                  </div>
                  <button onClick={() => setShowCreditoModal(false)} className="p-2 rounded-xl hover:bg-muted">
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Form */}
              <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-3">
                <p className="text-[11px] text-muted-foreground bg-green-50 rounded-xl px-3 py-2 border border-green-200">
                  📋 O PDF incluirá: identificação do produtor, propriedades cadastradas, histórico de {ciclosHistorico.length} ciclo(s) concluído(s), análise de capacidade de pagamento e declaração assinável.
                </p>

                {[
                  { key: 'nome', label: 'Nome completo', placeholder: 'João da Silva', required: true },
                  { key: 'cpf', label: 'CPF', placeholder: '000.000.000-00', required: true },
                  { key: 'telefone', label: 'Telefone', placeholder: '(66) 99999-9999' },
                  { key: 'municipio', label: 'Município', placeholder: 'Confresa' },
                ].map(({ key, label, placeholder, required }) => (
                  <div key={key}>
                    <label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      {label}{required && ' *'}
                    </label>
                    <input
                      type="text"
                      value={produtorForm[key]}
                      onChange={e => setProdutorForm(f => ({ ...f, [key]: e.target.value }))}
                      placeholder={placeholder}
                      className="w-full mt-1 rounded-xl border border-input px-3 py-2 text-[13px] bg-background outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                ))}

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Estado</label>
                  <select
                    value={produtorForm.estado}
                    onChange={e => setProdutorForm(f => ({ ...f, estado: e.target.value }))}
                    className="w-full mt-1 rounded-xl border border-input px-3 py-2 text-[13px] bg-background outline-none"
                  >
                    {['MT','PA','GO','MS','TO','AM','RO','AC','AP','RR','MA','PI','CE','RN','PB','PE','AL','SE','BA','MG','ES','RJ','SP','PR','SC','RS','DF'].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                {ciclosHistorico.length === 0 && (
                  <div className="rounded-xl bg-yellow-50 border border-yellow-200 px-3 py-2.5 text-[11px] text-yellow-800">
                    ⚠️ Você ainda não possui ciclos concluídos. O PDF terá menos informações financeiras, mas ainda é válido para apresentação inicial.
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-border flex gap-3 flex-shrink-0">
                <button
                  onClick={() => setShowCreditoModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-input text-[13px] font-medium text-muted-foreground"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleGerarCreditoPDF}
                  disabled={gerandoCredito || !produtorForm.nome || !produtorForm.cpf}
                  className="flex-1 py-2.5 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                  style={{ background: '#166534' }}
                >
                  <FileDown size={14} />
                  {gerandoCredito ? 'Gerando PDF…' : 'Gerar PDF'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
