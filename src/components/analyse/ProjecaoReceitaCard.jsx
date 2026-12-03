/** ProjecaoReceitaCard — extraído de AnalysePage. */
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { DollarSign } from 'lucide-react';
import { estimateKgAnual } from '../../constants/cropYields';
import { Card } from './ui';
import CalcNote from '../CalcNote';
import { fmtBRL, getCultura, safeResolveLifecycle, getRampFactor } from './utils';

function ProjecaoReceitaCard({ lotes, eventosColheita, anos = null }) {
  const now = new Date();
  const currentYear = now.getFullYear();

  // Default price per kg per cultura (user-editable)
  const defaultPrices = {};
  lotes.forEach(l => {
    const c = getCultura(l.cultura_id);
    if (!c) return;
    if (!(c.id in defaultPrices)) {
      defaultPrices[c.id] = c.venda?.precoUnitario ?? 3.5;
    }
  });
  const [prices, setPrices] = useState(defaultPrices);

  // ── Polpa / In-natura ─────────────────────────────────────────────────────
  // Per-cultura toggle: 'inNatura' | 'polpa'
  const [modoProjecao, setModoProjecao] = useState({});
  // % rendimento: kg polpa / kg fruta (default 70%)
  const [rendimentos, setRendimentos] = useState({});
  // Preço R$/kg da polpa processada
  const [precosPolpa, setPrecosPolpa] = useState({});

  const getModo = (cid) => modoProjecao[cid] ?? 'inNatura';
  const getRendimento = (cid) => rendimentos[cid] ?? 70;
  const getPrecoPolpa = (cid) => precosPolpa[cid] ?? (prices[cid] ?? 5) * 2;

  // Culture groups present
  const culturaGroups = {};
  lotes.forEach(l => {
    const c = getCultura(l.cultura_id);
    if (!c) return;
    if (!culturaGroups[c.id]) culturaGroups[c.id] = { cultura: c, lotes: [] };
    culturaGroups[c.id].lotes.push(l);
  });

  // Find earliest planting year across all lotes
  let minPlantYear = currentYear;
  lotes.forEach(l => {
    const y = new Date(l.data_plantio + 'T12:00:00').getFullYear();
    if (y < minPlantYear) minPlantYear = y;
  });

  // Build year range: min plant year → min plant year + 6 (or current + 5, whichever is later)
  const startYear = minPlantYear;
  const endYear = Math.max(currentYear + 4, minPlantYear + 6);
  // `anos` (período escolhido no painel, 1 a 5 anos) manda; sem ele, plantio → +6 anos.
  const years = anos?.length ? anos : Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);

  // ── Compute projected revenue per year — modo polpa vs in-natura ─────────
  // projByYear = projeção PRINCIPAL (polpa se ativado, in-natura caso contrário)
  // projInNaturaByYear = projeção de referência in-natura (sempre calculada, só exibida)
  const projByYear = {};
  const projInNaturaByYear = {};
  const projPolpaByYear = {};

  years.forEach(yr => {
    let totalPrincipal = 0;
    let totalInNatura = 0;
    let totalPolpa = 0;

    lotes.forEach(l => {
      const c = getCultura(l.cultura_id);
      if (!c) return;
      const plantYear = new Date(l.data_plantio + 'T12:00:00').getFullYear();
      const yearFromPlant = yr - plantYear;
      const factor = getRampFactor(c.id, yearFromPlant);
      if (factor === 0) return;

      const { kg } = estimateKgAnual(l, c.id, factor);
      const priceInNatura = prices[c.id] ?? c.venda?.precoUnitario ?? 3.5;
      const rendPct = getRendimento(c.id) / 100;
      const pricePolpa = getPrecoPolpa(c.id);
      const modo = getModo(c.id);

      const receitaInNatura = kg * priceInNatura;
      const receitaPolpa = kg * rendPct * pricePolpa;

      totalInNatura += receitaInNatura;
      totalPolpa += receitaPolpa;
      totalPrincipal += modo === 'polpa' ? receitaPolpa : receitaInNatura;
    });

    projByYear[yr] = totalPrincipal;
    projInNaturaByYear[yr] = totalInNatura;
    projPolpaByYear[yr] = totalPolpa;
  });

  // Check if any cultura has polpa mode on
  const anyPolpaModo = Object.values(culturaGroups).some(({ cultura }) =>
    getModo(cultura.id) === 'polpa'
  );

  // Actual revenue by year from vendas/colheita eventos
  const actualByYear = {};
  eventosColheita.forEach(ev => {
    if (!ev.data) return;
    const yr = parseInt(ev.data.substring(0, 4), 10);
    const lote = lotes.find(l => String(l.id) === String(ev.plantio_id));
    const cultura = lote ? getCultura(lote.cultura_id) : null;
    const priceKg = cultura ? (prices[cultura.id] ?? cultura?.venda?.precoUnitario ?? 0) : 0;
    const receita = (ev.quantidade_kg || 0) * priceKg;
    actualByYear[yr] = (actualByYear[yr] || 0) + receita;
  });

  const maxVal = Math.max(1,
    ...years.map(y => projByYear[y] || 0),
    ...years.map(y => actualByYear[y] || 0),
  );
  const totalProjAll = years.reduce((s, y) => s + (projByYear[y] || 0), 0);
  const hasCulturas = Object.keys(culturaGroups).length > 0;
  const fmtAnos = years.length === 1 ? `${years[0]}` : `${years[0]}–${years[years.length - 1]}`;
  // Emoji da fruta in-natura: o da cultura filtrada (ou genérico se houver várias)
  const gruposArr = Object.values(culturaGroups);
  const emojiFruta = gruposArr.length === 1 ? (gruposArr[0].cultura.emoji || '🌱') : '🌱';

  // --- Item 3: first harvest year indicator ---
  let receitaPrimeiraProducaoYear = null;
  lotes.forEach(l => {
    const c = getCultura(l.cultura_id);
    if (!c) return;
    const lc = safeResolveLifecycle(l, c);
    const plantYear = new Date(l.data_plantio + 'T12:00:00').getFullYear();
    for (const yr of years) {
      const factor = getRampFactor(c.id, yr - plantYear);
      if (factor > 0) {
        let candidateYear = yr;
        if (lc?.dataPrimeiraProducao) {
          candidateYear = lc.dataPrimeiraProducao.getFullYear();
        }
        if (receitaPrimeiraProducaoYear === null || candidateYear < receitaPrimeiraProducaoYear) {
          receitaPrimeiraProducaoYear = candidateYear;
        }
        break;
      }
    }
  });

  // Column width + gap for positioning the dashed line
  const receitaColWidth = 44;
  const receitaColGap = 8;
  const receitaColUnit = receitaColWidth + receitaColGap; // 52px per column

  if (!hasCulturas) return null;

  return (
    <Card>
      <div className="px-4 pt-4 pb-1 flex items-center gap-2 border-b border-neutral-50">
        <DollarSign size={14} className="text-accent-500" />
        <span className="text-[13px] font-bold text-neutral-700">Projeção de Receita — {fmtAnos}</span>
      </div>

      <div className="px-4 pt-2">
        <CalcNote>
          <li>Receita = produção estimada (kg) × preço por kg (editável acima).</li>
          <li>Produção (kg/ano) = nº de plantas (ou área) × rendimento da cultura × fator da curva de produção do ano.</li>
          <li>Preço: use o valor <strong>in natura</strong> (fruta fresca) ou o de <strong>polpa</strong> processada — cada um tem seu R$/kg.</li>
          <li>Não inclui custos — é receita bruta projetada.</li>
        </CalcNote>
      </div>

      {/* Price per kg editors */}
      <div className="px-4 pt-3 flex flex-wrap gap-3">
        {Object.values(culturaGroups).map(({ cultura }) => (
          <div key={cultura.id} className="flex items-center gap-1.5">
            <span className="text-[12px]">{cultura.emoji}</span>
            <span className="text-[10px] text-neutral-500 font-medium">{cultura.nome}:</span>
            <span className="text-[10px] text-neutral-400">R$</span>
            <input
              type="number"
              min="0"
              step="0.10"
              value={prices[cultura.id] ?? ''}
              onChange={e => setPrices(prev => ({ ...prev, [cultura.id]: parseFloat(e.target.value) || 0 }))}
              className="w-14 text-[11px] font-bold text-accent-700 bg-accent-50 rounded-lg px-2 py-1 border-0 outline-none text-right"
            />
            <span className="text-[10px] text-neutral-400">/kg</span>
          </div>
        ))}
      </div>

      {/* ── Polpa / In-natura toggles ─────────────────────────────────────────── */}
      <div className="px-4 pt-2 pb-1 flex flex-col gap-2">
        {Object.values(culturaGroups).map(({ cultura }) => {
          const modo = getModo(cultura.id);
          const isPolpa = modo === 'polpa';
          return (
            <div
              key={cultura.id}
              className="rounded-xl border p-3"
              style={{
                background: isPolpa ? 'var(--color-accent-50)' : 'var(--color-blue-50)',
                borderColor: isPolpa ? 'var(--color-accent-300)' : 'var(--color-blue-100)',
              }}
            >
              {/* Cultura header + toggle */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px]">{cultura.emoji}</span>
                  <span className="text-[12px] font-bold text-foreground">{cultura.nome}</span>
                </div>
                <div className="flex rounded-lg overflow-hidden border border-neutral-200 text-[10px] font-bold">
                  <button
                    onClick={() => setModoProjecao(p => ({ ...p, [cultura.id]: 'inNatura' }))}
                    className="px-2.5 py-1 transition-colors"
                    style={{
                      background: !isPolpa ? 'var(--color-accent-600)' : '#fff',
                      color: !isPolpa ? '#fff' : 'var(--color-neutral-500)',
                    }}
                  >
                    {cultura.emoji} In-natura
                  </button>
                  <button
                    onClick={() => setModoProjecao(p => ({ ...p, [cultura.id]: 'polpa' }))}
                    className="px-2.5 py-1 transition-colors"
                    style={{
                      background: isPolpa ? 'var(--color-accent-600)' : '#fff',
                      color: isPolpa ? '#fff' : 'var(--color-neutral-500)',
                    }}
                  >
                    🧃 Polpa
                  </button>
                </div>
              </div>

              {/* In-natura: só mostra preço (já editável acima, mas repetimos aqui para clareza) */}
              {!isPolpa && (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span>Preço fruta in-natura:</span>
                  <span className="text-neutral-400">R$</span>
                  <input
                    type="number" min="0" step="0.10"
                    value={prices[cultura.id] ?? ''}
                    onChange={e => setPrices(p => ({ ...p, [cultura.id]: parseFloat(e.target.value) || 0 }))}
                    className="w-16 text-[11px] font-bold text-accent-700 bg-white rounded-lg px-2 py-1 border border-neutral-200 outline-none text-right"
                  />
                  <span className="text-neutral-400">/kg</span>
                </div>
              )}

              {/* Polpa: rendimento + preço polpa + referência in-natura */}
              {isPolpa && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-3 items-center">
                    {/* Rendimento % */}
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-muted-foreground">Rendimento polpa:</span>
                      <input
                        type="number" min="1" max="100" step="1"
                        value={getRendimento(cultura.id)}
                        onChange={e => setRendimentos(p => ({ ...p, [cultura.id]: parseFloat(e.target.value) || 70 }))}
                        className="w-12 text-[11px] font-bold text-accent-700 bg-white rounded-lg px-2 py-1 border border-neutral-200 outline-none text-center"
                      />
                      <span className="text-muted-foreground">%</span>
                      <span className="text-[10px] text-neutral-400 ml-1">
                        (1 kg fruta → {(getRendimento(cultura.id) / 100).toFixed(2)} kg polpa)
                      </span>
                    </div>
                    {/* Preço polpa */}
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-muted-foreground">R$/kg polpa:</span>
                      <input
                        type="number" min="0" step="0.10"
                        value={precosPolpa[cultura.id] ?? getPrecoPolpa(cultura.id)}
                        onChange={e => setPrecosPolpa(p => ({ ...p, [cultura.id]: parseFloat(e.target.value) || 0 }))}
                        className="w-16 text-[11px] font-bold text-accent-700 bg-white rounded-lg px-2 py-1 border border-neutral-200 outline-none text-right"
                      />
                    </div>
                  </div>
                  {/* Referência in-natura (não entra nos gráficos) */}
                  <div
                    className="flex items-center gap-2 text-[10px] rounded-lg px-2 py-1.5"
                    style={{ background: 'var(--color-blue-50)', color: 'var(--color-neutral-500)' }}
                  >
                    <span>📊 Ref. in-natura (preço:</span>
                    <input
                      type="number" min="0" step="0.10"
                      value={prices[cultura.id] ?? ''}
                      onChange={e => setPrices(p => ({ ...p, [cultura.id]: parseFloat(e.target.value) || 0 }))}
                      className="w-14 text-[10px] font-bold bg-white rounded px-1.5 py-0.5 border border-neutral-200 outline-none text-right text-neutral-600"
                    />
                    <span>/kg) — referência apenas, não entra nos gráficos</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Comparativo polpa × in-natura (quando polpa ativo) ───────────────── */}
      {anyPolpaModo && (
        <div className="mx-4 mb-2 rounded-xl border border-accent-200 bg-accent-50 px-3 py-2.5">
          <p className="text-[10px] font-bold text-accent-700 uppercase tracking-wide mb-1.5">
            Comparativo de projeção — {years.length === 1 ? years[0] : `próximos ${years.length} anos`}
          </p>
          <div className="flex gap-4 flex-wrap">
            <div>
              <p className="text-[9px] text-accent-600/70 font-medium">🧃 Polpa (modo ativo)</p>
              <p className="text-[15px] font-black text-accent-700">
                {fmtBRL(years.reduce((s, y) => s + (projPolpaByYear[y] || 0), 0))}
              </p>
            </div>
            <div>
              <p className="text-[9px] text-neutral-500 font-medium">{emojiFruta} In-natura (referência)</p>
              <p className="text-[15px] font-bold text-neutral-600">
                {fmtBRL(years.reduce((s, y) => s + (projInNaturaByYear[y] || 0), 0))}
              </p>
            </div>
            <div>
              <p className="text-[9px] text-blue-500 font-medium">📈 Diferença</p>
              <p className="text-[15px] font-bold text-blue-600">
                {(() => {
                  const polpa = years.reduce((s, y) => s + (projPolpaByYear[y] || 0), 0);
                  const inNat = years.reduce((s, y) => s + (projInNaturaByYear[y] || 0), 0);
                  const diff = polpa - inNat;
                  return (diff >= 0 ? '+' : '') + fmtBRL(diff);
                })()}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Total projection chip */}
      {totalProjAll > 0 && (
        <div className="px-4 pt-2 flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1.5 bg-accent-50 rounded-xl px-3 py-1.5">
            <div className="w-2.5 h-2.5 rounded-sm bg-accent-400" />
            <div>
              <p className="text-[9px] text-accent-600/70 font-medium leading-none">
                {anyPolpaModo ? '🧃 Projeção com polpa' : `${emojiFruta} Projeção in-natura`} — {fmtAnos}
              </p>
              <p className="text-[14px] font-bold text-accent-700 leading-tight">{fmtBRL(totalProjAll)}</p>
            </div>
          </div>
          {anyPolpaModo && (
            <div className="inline-flex items-center gap-1.5 bg-neutral-50 rounded-xl px-3 py-1.5 border border-neutral-200">
              <div className="w-2.5 h-2.5 rounded-sm bg-neutral-400" />
              <div>
                <p className="text-[9px] text-neutral-500 font-medium leading-none">{emojiFruta} Ref. in-natura</p>
                <p className="text-[14px] font-bold text-neutral-600 leading-tight">
                  {fmtBRL(years.reduce((s, y) => s + (projInNaturaByYear[y] || 0), 0))}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bar chart */}
      <div className="px-3 pt-3 pb-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
        <div className="relative flex items-end gap-2" style={{ minWidth: years.length * receitaColUnit }}>
          {/* Item 3: first harvest dashed line */}
          {receitaPrimeiraProducaoYear !== null && years.includes(receitaPrimeiraProducaoYear) && (() => {
            const idx = years.indexOf(receitaPrimeiraProducaoYear);
            const lineLeft = idx * receitaColUnit + receitaColWidth / 2;
            return (
              <motion.div
                style={{
                  position: 'absolute',
                  left: lineLeft,
                  top: 0,
                  bottom: 16,
                  width: 1,
                  borderLeft: '1px dashed var(--color-accent-600)',
                  pointerEvents: 'none',
                  zIndex: 10,
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4, delay: 0.3 }}
              >
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: 4,
                  background: 'rgba(255,255,255,0.92)',
                  borderRadius: 4,
                  padding: '1px 4px',
                  whiteSpace: 'nowrap',
                  fontSize: 9,
                  fontWeight: 700,
                  color: 'var(--color-accent-600)',
                  lineHeight: 1.4,
                }}>
                  🌾 Início
                </div>
              </motion.div>
            );
          })()}

          {years.map(yr => {
            const proj = projByYear[yr] || 0;
            const actual = actualByYear[yr] || 0;
            const isPast = yr < currentYear;
            const isCurrent = yr === currentYear;
            const projH = Math.round((proj / maxVal) * 90);
            const actualH = Math.round((actual / maxVal) * 90);
            const hasData = proj > 0 || actual > 0;
            return (
              <div key={yr} className="flex flex-col items-center flex-shrink-0" style={{ width: receitaColWidth }}>
                {/* Value on top */}
                {hasData && (
                  <span className="text-[8px] text-neutral-400 font-medium mb-0.5 text-center leading-none">
                    {proj >= 1000 ? `${Math.round(proj / 1000)}k` : proj > 0 ? `${Math.round(proj)}` : ''}
                  </span>
                )}
                <div className="flex items-end gap-1" style={{ height: 94 }}>
                  {/* Projected bar */}
                  <motion.div
                    className="rounded-t flex-shrink-0"
                    style={{
                      width: actual > 0 ? 16 : 28,
                      backgroundColor: proj > 0
                        ? (isCurrent ? 'var(--color-accent-600)' : isPast ? 'var(--color-accent-300)' : 'var(--color-accent-400)')
                        : 'transparent',
                    }}
                    initial={{ height: 0 }}
                    animate={{ height: projH || (hasData && proj > 0 ? 2 : 0) }}
                    transition={{ duration: 0.7, ease: 'easeOut', delay: 0.05 }}
                  />
                  {/* Actual bar */}
                  {actual > 0 && (
                    <motion.div
                      className="rounded-t flex-shrink-0"
                      style={{ width: 16, backgroundColor: 'var(--color-blue-400)' }}
                      initial={{ height: 0 }}
                      animate={{ height: actualH || 2 }}
                      transition={{ duration: 0.7, ease: 'easeOut', delay: 0.1 }}
                    />
                  )}
                </div>
                {/* Year label */}
                <span className="text-[9px] font-bold mt-1 text-center leading-none"
                  style={{ color: isCurrent ? 'var(--color-accent-600)' : isPast ? 'var(--color-blue-200)' : 'var(--color-neutral-400)' }}>
                  {yr}
                </span>
                {isCurrent && <div className="w-1 h-1 rounded-full bg-accent-400 mt-0.5" />}
              </div>
            );
          })}
        </div>
        {/* Legend */}
        <div className="flex items-center gap-4 mt-2 px-1">
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-accent-400" />
            <span className="text-[9px] text-neutral-400">Projetada</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-blue-400" />
            <span className="text-[9px] text-neutral-400">Realizada</span>
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <p className="px-4 pb-3 text-[9px] text-neutral-400 leading-relaxed">
        * Projeção baseada na curva média de produção por cultura. Resultados reais podem variar conforme manejo, clima e variedade.
      </p>
    </Card>
  );
}
export default ProjecaoReceitaCard;
