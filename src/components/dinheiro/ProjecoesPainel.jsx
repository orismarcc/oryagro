import React, { useState, useEffect } from 'react';
import { useCurvasProducao } from '../../hooks/useCurvasProducao';
import { motion, AnimatePresence } from 'framer-motion';
import { exportarRelatorioPDF } from '../../lib/pdfExport';
import { loadTodosLotes } from '../../hooks/useSupabaseSync';
import { loadColheitas } from '../../hooks/useProducaoRegistros';
import { loadTodasVendas, loadCiclosHistorico } from '../../hooks/useGestao';
import { parseCicloDias } from '../../lib/lifecycle';
import { logDbError } from '../../lib/logger';
import { estimateKgAnual } from '../../constants/cropYields';
import { formatDate, formatDateShort, getCultura, safeResolveLifecycle, fmtBRL, getRampFactor } from '../analyse/utils';
import { Card } from '../analyse/ui';
import CalcNote from '../CalcNote';
import BenchmarkingCiclosCard from '../analyse/BenchmarkingCiclosCard';
import ProjecaoReceitaCard from '../analyse/ProjecaoReceitaCard';
import ProjecaoKgCard from '../analyse/ProjecaoKgCard';
import {
  Sprout,
  TrendingUp,
  Leaf,
  CheckCircle2,
  CalendarDays,
  Clock,
  DollarSign,
  FileDown,
  ChevronDown,
} from 'lucide-react';

/* ─── Próximas colheitas ─────────────────────────────────── */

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
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-neutral-50">
        <CalendarDays size={14} className="text-accent-500" />
        <span className="text-[13px] font-bold text-neutral-700">Próximas Colheitas</span>
      </div>
      <div className="divide-y divide-neutral-50">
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
              <span className="flex-shrink-0 text-[10px] font-bold text-accent-600 bg-accent-50 rounded-full px-2 py-0.5">
                em {diasRestantes}d
              </span>
            );
          } else {
            etiqueta = (
              <span className="flex-shrink-0 text-[10px] font-medium text-neutral-400 bg-neutral-50 rounded-full px-2 py-0.5">
                {dataBR}
              </span>
            );
          }

          return (
            <div key={lote.id} className="flex items-center gap-3 px-4 py-3">
              <span className="text-[18px] leading-none flex-shrink-0">{cultura.emoji}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-bold text-neutral-800 truncate">{lote.nome}</p>
                <p className="text-[10px] text-neutral-400">{cultura.nome}</p>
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

function HistoricoList({ lotes }) {
  const sorted = [...lotes].sort(
    (a, b) => new Date(b.data_plantio) - new Date(a.data_plantio)
  );

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-neutral-50">
        <CalendarDays size={14} className="text-accent-500" />
        <span className="text-[13px] font-bold text-neutral-700">Histórico de Lotes</span>
        <span className="ml-auto text-[10px] text-neutral-400">{lotes.length} lotes</span>
      </div>
      <div className="divide-y divide-neutral-50">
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
                    <p className="text-[13px] font-bold text-neutral-800 truncate">{lote.nome}</p>
                    <p className="text-[10px] text-neutral-400">
                      {cultura?.nome || '—'} · {formatDate(lote.data_plantio)}
                    </p>
                  </div>
                  {pronto ? (
                    <span className="flex-shrink-0 flex items-center gap-1 text-[10px] font-bold text-accent-600 bg-accent-50 rounded-full px-2 py-0.5">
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
                  <div className="flex-1 h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, backgroundColor: pronto ? 'var(--color-accent-500)' : cor }}
                    />
                  </div>
                  <span className="text-[10px] text-neutral-400 flex-shrink-0">
                    {diasDecorridos}d / {diasPrimeiraProducao}d
                  </span>
                </div>

                <p className="text-[10px] text-neutral-400">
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
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-neutral-50">
        <Clock size={14} className="text-neutral-400" />
        <span className="text-[13px] font-bold text-neutral-600">Safras Anteriores</span>
        <span className="ml-auto text-[10px] text-neutral-400">{colhidos.length} colhidos</span>
      </div>
      <div className="divide-y divide-neutral-50">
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
                <p className="text-[12px] font-bold text-neutral-600 truncate">{lote.nome}</p>
                <p className="text-[10px] text-neutral-400">
                  {cultura?.nome || '—'} · Plantio: {formatDate(lote.data_plantio)}
                </p>
              </div>
              <span className="flex-shrink-0 text-[10px] font-bold text-neutral-400 bg-neutral-100 rounded-full px-2 py-0.5">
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
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-neutral-50">
        <TrendingUp size={14} className="text-accent-500" />
        <span className="text-[13px] font-bold text-neutral-700">Produção Estimada por Lote</span>
        <span className="ml-auto text-[10px] text-neutral-400">{fmtBRL(totalReceita)}</span>
      </div>
      <div className="px-4 pt-2">
        <CalcNote>
          <li>Receita estimada por lote = produção (kg) × preço/kg da cultura.</li>
          <li>Produção usa nº de plantas/área × rendimento × curva de produção do ano.</li>
          <li>Receita bruta projetada (não desconta custos).</li>
        </CalcNote>
      </div>
      <div className="divide-y divide-neutral-50">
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
                  <p className="text-[12px] font-bold text-neutral-800 truncate">{lote.nome}</p>
                  <p className="text-[10px] text-neutral-400">
                    {cultura.nome}
                    {isCampo && lote.area_ha ? ` · ${parseFloat(lote.area_ha).toFixed(2)} ha` : ''}
                    {' · '}{Math.round(qtdKg).toLocaleString('pt-BR')} {unidadeDisplay}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[12px] font-bold text-accent-700">{fmtBRL(receita)}</p>
                  {pronto ? (
                    <span className="text-[9px] font-bold text-amber-600 bg-amber-50 rounded-full px-1.5 py-0.5">
                      ⚠️ colher
                    </span>
                  ) : harvestDate ? (
                    <span className="text-[9px] text-neutral-400">
                      {diasRestantes != null && diasRestantes <= 60
                        ? `em ${diasRestantes}d`
                        : String(harvestDate.getFullYear())}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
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
      <div className="w-16 h-16 rounded-full bg-accent-50 flex items-center justify-center">
        <Sprout size={28} className="text-accent-400" />
      </div>
      <p className="text-[14px] font-bold text-neutral-700">Nenhum lote cadastrado</p>
      <p className="text-[12px] text-neutral-400 leading-relaxed">
        Crie seu primeiro lote no Dashboard para visualizar as análises de produção.
      </p>
    </div>
  );
}

/* ─── Loading spinner ─────────────────────────────────────── */

function Spinner() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24">
      <div className="w-8 h-8 border-2 border-accent-200 border-t-accent-500 rounded-full animate-spin" />
      <p className="text-[12px] text-neutral-400">Carregando análises…</p>
    </div>
  );
}

/* ─── Main component ──────────────────────────────────────── */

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
        <span className="text-[10px] font-bold uppercase tracking-widest text-accent-700/60">{label}</span>
        <ChevronDown
          size={14}
          className="text-neutral-400"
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

/**
 * ProjecoesPainel — aba "Projeções" da tela Dinheiro: produção em kg e receita
 * em R$ projetadas por ano e por lote, próximas colheitas e o histórico de
 * safras/ciclos. (Era a antiga tela Análise.)
 */
export default function ProjecoesPainel() {
  // Popula o cache singleton de curvas_producao para que getRampFactor use dados do BD
  useCurvasProducao();

  const [lotes, setLotes] = useState([]);
  const [eventosColheita, setEventosColheita] = useState([]);
  const [todasVendas, setTodasVendas] = useState([]);
  const [ciclosHistorico, setCiclosHistorico] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [selectedLoteId, setSelectedLoteId] = useState(null); // null = todos
  const [horizonte, setHorizonte] = useState(1); // anos nas projeções (1 a 5)

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadTodosLotes(500), loadColheitas(), loadTodasVendas(), loadCiclosHistorico()])
      .then(([data, eventos, vendas, ciclos]) => {
        if (cancelled) return;
        setLotes(Array.isArray(data) ? data : []);
        setEventosColheita(Array.isArray(eventos) ? eventos : []);
        setTodasVendas(Array.isArray(vendas) ? vendas : []);
        setCiclosHistorico(Array.isArray(ciclos) ? ciclos : []);
        setLoading(false);
      })
      .catch((err) => {
        logDbError('ProjecoesPainel.load', err);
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

  const lotesAtivos = lotes.filter((l) => l.status === 'ativo');
  const lotesFiltrados = selectedLoteId
    ? lotesAtivos.filter((l) => String(l.id) === selectedLoteId)
    : lotesAtivos;

  if (loading) return <Spinner />;
  if (lotes.length === 0) return <EmptyState />;

  // Produção e receita estimadas do ano corrente; se ainda for zero (lotes no
  // 1º ano da curva), mostra o próximo ano — é o que interessa planejar.
  const estimarAno = (ano) => lotesFiltrados.reduce((acc, l) => {
    const c = getCultura(l.cultura_id);
    if (!c || !l.data_plantio) return acc;
    const anoPlantio = new Date(l.data_plantio + 'T12:00:00').getFullYear();
    const { kg } = estimateKgAnual(l, c.id, getRampFactor(c.id, ano - anoPlantio));
    return { kg: acc.kg + kg, receita: acc.receita + kg * (c.venda?.precoUnitario ?? 3.5) };
  }, { kg: 0, receita: 0 });
  const anoHoje = new Date().getFullYear();
  let anoAtual = anoHoje;
  let { kg: kgAnoAtual, receita: receitaAnoAtual } = estimarAno(anoHoje);
  if (kgAnoAtual <= 0) {
    const prox = estimarAno(anoHoje + 1);
    if (prox.kg > 0) { anoAtual = anoHoje + 1; kgAnoAtual = prox.kg; receitaAnoAtual = prox.receita; }
  }
  // Anos das projeções: a partir do ano com produção (o mesmo dos indicadores)
  const anosProj = Array.from({ length: horizonte }, (_, i) => anoAtual + i);
  const areaFilt = lotesFiltrados.reduce((s, l) => s + (l.area_ha || 0), 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Filtro por lote + PDF */}
      <div className="flex items-center gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1 flex-1" style={{ scrollbarWidth: 'none' }}>
          {lotesAtivos.length > 1 && (
            <>
              <FiltroPill ativo={!selectedLoteId} onClick={() => setSelectedLoteId(null)}>Todos</FiltroPill>
              {lotesAtivos.map((l) => {
                const c = getCultura(l.cultura_id);
                const ativo = selectedLoteId === String(l.id);
                return (
                  <FiltroPill key={l.id} ativo={ativo} cor={c?.cor} onClick={() => setSelectedLoteId(ativo ? null : String(l.id))}>
                    {c?.emoji && <span>{c.emoji}</span>}
                    <span className="truncate max-w-[90px]">{l.nome}</span>
                  </FiltroPill>
                );
              })}
            </>
          )}
        </div>
        <button
          onClick={handleExportPDF}
          disabled={exportingPDF}
          className="flex-shrink-0 flex items-center gap-1.5 text-[11px] font-bold rounded-lg px-3 py-1.5 border disabled:opacity-40"
          style={{ borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)', background: '#fff' }}
          title="Relatório de produção (PDF)"
        >
          <FileDown size={12} />
          {exportingPDF ? 'Gerando…' : 'PDF'}
        </button>
      </div>

      {/* Indicadores do ano */}
      <div className="grid grid-cols-2 gap-2">
        <Indicador Icon={Sprout} rotulo={`Produção ${anoAtual}`} valor={kgAnoAtual > 0 ? `${(kgAnoAtual / 1000).toFixed(1)} t` : '—'} />
        <Indicador Icon={DollarSign} rotulo={`Receita ${anoAtual}`} valor={receitaAnoAtual > 0 ? fmtBRL(receitaAnoAtual) : '—'} />
        <Indicador Icon={Leaf} rotulo="Lotes ativos" valor={lotesFiltrados.length} />
        <Indicador Icon={TrendingUp} rotulo="Área cultivada" valor={`${areaFilt.toFixed(2)} ha`} />
      </div>

      {/* Período das projeções: 1 ano por padrão, até 5 */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex-shrink-0">Período</span>
        <div className="flex gap-1 flex-1">
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} onClick={() => setHorizonte(n)}
              className="flex-1 py-1.5 rounded-lg text-[11.5px] font-bold transition-colors"
              style={horizonte === n
                ? { background: 'var(--color-accent-700)', color: 'white' }
                : { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
              {n === 1 ? '1 ano' : `${n} anos`}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground -mt-3">
        {anosProj.length === 1 ? `Projeção de ${anosProj[0]}` : `Projeção de ${anosProj[0]} a ${anosProj[anosProj.length - 1]}`}
      </p>

      <CollapsibleCard label="Receita projetada (R$)">
        <ProjecaoReceitaCard lotes={lotesFiltrados} eventosColheita={eventosColheita} anos={anosProj} />
      </CollapsibleCard>
      <CollapsibleCard label="Produção projetada (kg/ano)">
        <ProjecaoKgCard lotes={lotesFiltrados} eventosColheita={eventosColheita} allLotes={lotes} anos={anosProj} />
      </CollapsibleCard>
      <CollapsibleCard label="Receita por lote">
        <ProjecaoProducaoCard lotes={lotesFiltrados} />
      </CollapsibleCard>
      <CollapsibleCard label="Próximas colheitas">
        <ProximasColheitasCard lotes={lotesFiltrados} />
      </CollapsibleCard>
      <CollapsibleCard label="Desempenho por ciclo" defaultOpen={false}>
        <BenchmarkingCiclosCard ciclosHistorico={ciclosHistorico} lotesAtivos={lotesAtivos} />
      </CollapsibleCard>
      <CollapsibleCard label="Histórico de lotes" defaultOpen={false}>
        <HistoricoList lotes={lotesFiltrados} />
      </CollapsibleCard>
      <CollapsibleCard label="Safras anteriores" defaultOpen={false}>
        <SafrasAnterioresCard lotes={lotes} />
      </CollapsibleCard>
    </div>
  );
}

function FiltroPill({ ativo, cor = 'var(--color-accent-700)', onClick, children }) {
  return (
    <button onClick={onClick}
      className="flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors"
      style={ativo
        ? { background: cor, borderColor: cor, color: '#fff' }
        : { background: '#fff', borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)' }}>
      {children}
    </button>
  );
}

function Indicador({ Icon, rotulo, valor }) {
  return (
    <div className="card px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
        <Icon size={12} /> {rotulo}
      </p>
      <p className="text-[17px] font-extrabold text-foreground mt-0.5 truncate">{valor}</p>
    </div>
  );
}
