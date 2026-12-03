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
import { formatDate, formatDateShort, getCultura, safeResolveLifecycle, getRampFactor } from '../analyse/utils';
import { Card } from '../analyse/ui';
import CalcNote from '../CalcNote';
import BenchmarkingCiclosCard from '../analyse/BenchmarkingCiclosCard';
import ResumoProjecao from './projecoes/ResumoProjecao';
import ReceitaPorAno from './projecoes/ReceitaPorAno';
import AnoCard from './projecoes/AnoCard';
import ConsolidacaoCard from './projecoes/ConsolidacaoCard';
import MixFrutas from './projecoes/MixFrutas';
import {
  mixPadrao, projetarAnosMix, somarPeriodo, podePolpa, vendePorFruto, frutosNoAno, diaColheitaGuia, lerMixSalvo,
  colheitaUnica, producaoCicloNoAno,
  faseProducao, fatorPonderado, anoConsolidacao, salvarMix,
} from '../../lib/projecaoMix';
import {
  Sprout,
  TrendingUp,
  Leaf,
  CheckCircle2,
  CalendarDays,
  Clock,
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

function Secao({ titulo, sub, children, delay = 0 }) {
  return (
    <motion.section
      className="flex flex-col gap-2"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      <div className="px-1">
        <h3 className="text-[14px] font-bold text-foreground">{titulo}</h3>
        {sub && <p className="text-[11px] text-muted-foreground leading-snug">{sub}</p>}
      </div>
      {children}
    </motion.section>
  );
}

/**
 * Colheita do lote no ano.
 *  - Perene: kg pela curva de produção (idade do lote).
 *  - Colheita única (anual: abacaxi, mandioca, melancia…): a produção do ciclo
 *    entra UMA vez, no ano da colheita do guia, e acaba — sem continuidade.
 *    Por fruto (abacaxi): 1 fruto por planta × pegamento.
 */
/**
 * Produção plena do lote (kg por ano, ou por ciclo nas anuais). Usa a tabela de
 * rendimentos (cropYields); se a cultura não estiver lá (melancia, quiabo,
 * cupuaçu…), usa o rendimento por hectare do cadastro da cultura × área × pegamento.
 */
function kgPlenoLote(lote, cultura) {
  const kg = estimateKgAnual(lote, cultura.id, 1).kg;
  if (kg > 0) return kg;
  const porHa = Number(cultura.venda?.producaoKgPorHa) || 0;
  const area = parseFloat(lote.area_ha) || 0;
  return Math.round(porHa * area * ((cultura.venda?.sobrevivencia ?? 90) / 100));
}

function kgDoAno(lote, cultura, ano) {
  if (!lote.data_plantio) return 0;
  if (colheitaUnica(cultura)) {
    const diasColheita = diaColheitaGuia(cultura) ?? safeResolveLifecycle(lote, cultura)?.diasPrimeiraProducao;
    if (vendePorFruto(cultura)) {
      return frutosNoAno({
        plantas: parseFloat(lote.total_plantas) || 0,
        sobrevivencia: cultura.venda?.sobrevivencia ?? 90,
        dataPlantio: lote.data_plantio, diasColheita, ano,
      });
    }
    return producaoCicloNoAno({
      quantidadeCiclo: kgPlenoLote(lote, cultura),
      dataPlantio: lote.data_plantio, diasColheita, ano,
    });
  }
  const anoPlantio = new Date(lote.data_plantio + 'T12:00:00').getFullYear();
  return Math.round(kgPlenoLote(lote, cultura) * getRampFactor(cultura.id, ano - anoPlantio));
}

/**
 * ProjecoesPainel — aba "Projeções" da tela Dinheiro. Ordem pensada para ler de
 * cima para baixo: quanto entra (resumo) → quando entra (ano a ano) → de onde
 * vem e para onde vai a colheita (in natura + polpa, editável) → por lote →
 * próximas colheitas e histórico.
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
  // Destino da colheita por cultura (in natura × polpa, preços, rendimento) — fica no aparelho
  const [mixSalvo, setMixSalvo] = useState(() => lerMixSalvo());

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

  const alterarMix = (culturaId, patch) => {
    setMixSalvo((prev) => {
      const prox = { ...prev, [culturaId]: { ...(prev[culturaId] || {}), ...patch } };
      salvarMix(prox);
      return prox;
    });
  };

  const lotesAtivos = lotes.filter((l) => l.status === 'ativo');
  const lotesFiltrados = selectedLoteId
    ? lotesAtivos.filter((l) => String(l.id) === selectedLoteId)
    : lotesAtivos;

  if (loading) return <Spinner />;
  if (lotes.length === 0) return <EmptyState />;

  const mixDe = (cultura) => mixPadrao(cultura, mixSalvo[cultura.id]);
  const projetar = (ls, anos) => projetarAnosMix({ lotes: ls, anos, getCultura, kgDoAno, mixDe });

  // Começa no 1º ano com colheita (lotes ainda crescendo não puxam anos vazios).
  const anoHoje = new Date().getFullYear();
  let anoInicio = anoHoje;
  // (procura até 3 anos à frente: o abacaxi plantado no fim do ano só colhe no 2º ano)
  const colhe = (ano) => { const [l] = projetar(lotesFiltrados, [ano]); return l.kg + l.frutos; };
  for (let a = anoHoje; a <= anoHoje + 3; a++) {
    if (colhe(a) > 0) { anoInicio = a; break; }
  }
  const anosProj = Array.from({ length: horizonte }, (_, i) => anoInicio + i);
  const rotuloPeriodo = anosProj.length === 1 ? String(anosProj[0]) : `${anosProj[0]} a ${anosProj[anosProj.length - 1]}`;
  const linhas = projetar(lotesFiltrados, anosProj);
  const total = somarPeriodo(linhas);

  // Culturas presentes (uma vez cada) — configuração do destino/preços
  const culturasMap = {};
  for (const l of lotesFiltrados) {
    const c = getCultura(l.cultura_id);
    if (c && !culturasMap[c.id]) culturasMap[c.id] = c;
  }
  const itensMix = Object.values(culturasMap)
    .map((cultura) => ({ cultura, mix: mixDe(cultura) }))
    .sort((a, b) => (podePolpa(b.cultura.id) - podePolpa(a.cultura.id)) || a.cultura.nome.localeCompare(b.cultura.nome));
  const temFruta = itensMix.some((x) => podePolpa(x.cultura.id));

  // ── Fase da produção: em que ponto da curva cada lote/cultura está no ano ──
  const fatorDe = (lote, ano) => {
    const c = getCultura(lote.cultura_id);
    if (!c || !lote.data_plantio) return 0;
    return getRampFactor(c.id, ano - new Date(lote.data_plantio + 'T12:00:00').getFullYear());
  };
  const pesoPleno = (lote, c) => kgPlenoLote(lote, c) || 1;
  const FASE_UNICA = { chave: 'ciclo', pct: 100, rotulo: 'Colheita única · o ciclo encerra' };
  const faseLote = (lote, c, ano, qtd) => (colheitaUnica(c)
    ? (qtd > 0 ? FASE_UNICA : null)
    : faseProducao(fatorDe(lote, ano), fatorDe(lote, ano - 1)));
  const fasesPorAno = Object.fromEntries(anosProj.map((ano) => {
    const porCultura = {};
    for (const c of Object.values(culturasMap)) {
      const ls = lotesFiltrados.filter((l) => l.cultura_id === c.id);
      if (colheitaUnica(c)) {
        const linha = linhas.find((x) => x.ano === ano);
        porCultura[c.id] = linha?.porCultura[c.id]
          ? { ...FASE_UNICA, rotulo: vendePorFruto(c) ? 'Colheita única · 1 fruto por planta, o ciclo encerra' : FASE_UNICA.rotulo }
          : null;
        continue;
      }
      const f = (a) => fatorPonderado(ls.map((l) => ({ fator: fatorDe(l, a), peso: pesoPleno(l, c) })));
      porCultura[c.id] = faseProducao(f(ano), f(ano - 1));
    }
    return [ano, porCultura];
  }));

  // ── Consolidação: 1º ano com todos os lotes (exceto colheita única) plenos ──
  const ehCicloUnico = (l) => colheitaUnica(getCultura(l.cultura_id));
  const lotesRampa = lotesFiltrados.filter((l) => getCultura(l.cultura_id) && !ehCicloUnico(l));
  const anoCons = anoConsolidacao({ lotes: lotesFiltrados, fatorDe, ignorar: ehCicloUnico, anoInicio: anoHoje });
  const fimRampa = Math.min(anoCons ?? anoHoje + 6, anoHoje + 9);
  const rampa = [];
  if (lotesRampa.length) {
    for (let ano = anoHoje; ano <= fimRampa; ano++) {
      const f = fatorPonderado(lotesRampa.map((l) => {
        const c = getCultura(l.cultura_id);
        return { fator: fatorDe(l, ano), peso: pesoPleno(l, c) * (mixDe(c).precoInNatura || 1) };
      }));
      if (f <= 0 && !rampa.length) continue; // começa no 1º ano com colheita
      rampa.push({ ano, pct: Math.round(Math.min(f, 1) * 100) });
    }
  }
  const receitaCons = anoCons ? projetar(lotesRampa, [anoCons])[0].receita : 0;
  const foraDaConta = [...new Set(lotesFiltrados.filter(ehCicloUnico).map((l) => getCultura(l.cultura_id).nome))];

  // Por lote, EM CADA ANO (vai dentro do card do ano)
  const lotesPorAno = Object.fromEntries(anosProj.map((a) => [a, []]));
  for (const lote of lotesFiltrados) {
    const cultura = getCultura(lote.cultura_id);
    if (!cultura) continue;
    const porFruto = vendePorFruto(cultura);
    projetar([lote], anosProj).forEach((ln) => {
      if (ln.receita <= 0 && ln.kg + ln.frutos <= 0) return;
      lotesPorAno[ln.ano].push({
        lote, cultura, porFruto, qtd: porFruto ? ln.frutos : ln.kg, receita: ln.receita, receitaPolpa: ln.receitaPolpa,
        fase: faseLote(lote, cultura, ln.ano, porFruto ? ln.frutos : ln.kg),
      });
    });
  }
  for (const a of anosProj) lotesPorAno[a].sort((x, y) => y.receita - x.receita);

  // Já registrado (colheitas lançadas × preço in natura), por ano
  const realizado = {};
  const idsFiltrados = new Set(lotesFiltrados.map((l) => String(l.id)));
  for (const ev of eventosColheita) {
    if (!ev.data || !idsFiltrados.has(String(ev.plantio_id))) continue;
    const lote = lotesFiltrados.find((l) => String(l.id) === String(ev.plantio_id));
    const c = lote && getCultura(lote.cultura_id);
    if (!c) continue;
    const ano = parseInt(ev.data.substring(0, 4), 10);
    realizado[ano] = (realizado[ano] || 0) + (ev.quantidade_kg || 0) * mixDe(c).precoInNatura;
  }

  const areaFilt = lotesFiltrados.reduce((s, l) => s + (parseFloat(l.area_ha) || 0), 0);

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
          style={{ borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)', background: 'var(--color-background)' }}
          title="Relatório de produção (PDF)"
        >
          <FileDown size={12} />
          {exportingPDF ? 'Gerando…' : 'PDF'}
        </button>
      </div>

      {/* Período das projeções: 1 ano por padrão, até 5 */}
      <div className="flex items-center gap-2 -mt-2">
        <span className="text-[11px] font-semibold text-muted-foreground flex-shrink-0">Período</span>
        <div className="relative flex gap-1 flex-1 rounded-xl p-1" style={{ background: 'var(--color-neutral-100)' }}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} onClick={() => setHorizonte(n)}
              className="relative flex-1 py-1.5 rounded-lg text-[11.5px] font-bold"
              style={{ color: horizonte === n ? 'white' : 'var(--color-neutral-500)' }}>
              {horizonte === n && (
                <motion.span layoutId="periodo-ativo" className="absolute inset-0 rounded-lg"
                  style={{ background: 'var(--color-accent-700)' }}
                  transition={{ type: 'spring', stiffness: 400, damping: 34 }} />
              )}
              <span className="relative">{n === 1 ? '1 ano' : `${n} anos`}</span>
            </button>
          ))}
        </div>
      </div>

      {/* O período inteiro: um card só */}
      <ResumoProjecao total={total} rotuloPeriodo={rotuloPeriodo} temPolpa={temFruta}>
        <ReceitaPorAno linhas={linhas} realizado={realizado} />
      </ResumoProjecao>

      <ConsolidacaoCard rampa={rampa} ano={anoCons} receitaAno={receitaCons} foraDaConta={foraDaConta} />

      <div className="grid grid-cols-2 gap-2 -mt-2">
        <Indicador Icon={Leaf} rotulo="Lotes ativos" valor={lotesFiltrados.length} />
        <Indicador Icon={TrendingUp} rotulo="Área cultivada" valor={`${areaFilt.toFixed(2)} ha`} />
      </div>

      {/* Cada ano no seu card: colheita, culturas (fresco × polpa) e lotes */}
      <Secao
        titulo={anosProj.length === 1 ? `Detalhe de ${anosProj[0]}` : 'Ano a ano'}
        sub="O que se colhe e quanto entra em cada ano, por cultura e por lote."
        delay={0.05}
      >
        {linhas.map((ln, i) => (
          <AnoCard key={ln.ano} linha={ln} lotes={lotesPorAno[ln.ano]} fases={fasesPorAno[ln.ano]} realizado={realizado[ln.ano] || 0} i={i} />
        ))}
      </Secao>

      {itensMix.length > 0 && (
        <Secao
          titulo={temFruta ? 'Destino da colheita e preços' : 'Preços de venda'}
          sub={temFruta
            ? 'Divida cada fruta entre venda in natura e polpa: os cards dos anos somam as duas. Fica salvo neste aparelho.'
            : 'Ajuste o preço por kg de cada cultura. Fica salvo neste aparelho.'}
          delay={0.1}
        >
          <MixFrutas itens={itensMix} onChange={alterarMix} />
        </Secao>
      )}

      <CollapsibleCard label="Próximas colheitas" delay={0.2}>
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

      <CalcNote>
        <li>Produção do ano = plantas (ou área) × rendimento da cultura × curva de produção da idade do lote.</li>
        <li>In natura: kg frescos × R$/kg (abacaxi: frutos × R$/fruto, 1 fruto por planta). Polpa: kg de fruta × rendimento (%) — ou frutos × kg de polpa por fruto — × R$/kg da polpa.</li>
        <li>Culturas anuais (abacaxi, mandioca, melancia…) colhem uma vez, no ano da colheita do guia, e o ciclo acaba; perenes seguem a curva de produção pela idade do lote.</li>
        <li>Receita bruta: não desconta custos (adubo, mão de obra, processamento da polpa, frete).</li>
      </CalcNote>
    </div>
  );
}

function FiltroPill({ ativo, cor = 'var(--color-accent-700)', onClick, children }) {
  return (
    <button onClick={onClick}
      className="flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors"
      style={ativo
        ? { background: cor, borderColor: cor, color: 'white' }
        : { background: 'var(--color-background)', borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)' }}>
      {children}
    </button>
  );
}

function Indicador({ Icon, rotulo, valor }) {
  return (
    <div className="card px-3.5 py-2.5">
      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-muted-foreground">
        <Icon size={12} /> {rotulo}
      </p>
      <p className="text-[15px] font-extrabold text-foreground mt-0.5 truncate">{valor}</p>
    </div>
  );
}
