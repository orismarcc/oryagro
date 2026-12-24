import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, MapPin } from 'lucide-react';
import { calcularPlantas } from '../hooks/useSimulador';
import { registrarPlantio } from '../hooks/useSupabaseSync';
import { geojsonToPoints } from '../lib/geo';
import PropagacaoSelector from './PropagacaoSelector';
import AnaliseSoloForm from './AnaliseSoloForm';
import TalhaoMapEditor from './TalhaoMapEditor';
import TalhaoMapPreview from './TalhaoMapPreview';

/** Converte o painel de análise (strings do form) em números para o banco. */
function sanitizeAnalise(analise) {
  const out = {};
  Object.entries(analise || {}).forEach(([k, v]) => {
    if (v === '' || v == null) return;
    const n = parseFloat(String(v).replace(',', '.'));
    if (Number.isFinite(n)) out[k] = n;
  });
  return Object.keys(out).length ? out : null;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// ── Sub-components ─────────────────────────────────────────────────────────

function LabelInput({ label, value, onChange, step = '1', min, suffix }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        {label}{suffix ? ` (${suffix})` : ''}
      </label>
      <input
        type="number"
        value={value}
        step={step}
        min={min}
        onChange={e => onChange(e.target.value)}
        className="px-3 py-2 rounded-xl text-[13px] font-semibold text-foreground outline-none"
        style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-neutral-200)' }}
      />
    </div>
  );
}

function Metric({ label, value, cor }) {
  return (
    <div className="rounded-xl p-2 text-center" style={{ background: `color-mix(in srgb, ${cor} 5%, transparent)` }}>
      <p className="text-[9px] text-muted-foreground uppercase tracking-wider mb-0.5 leading-none">{label}</p>
      <p className="text-[13px] font-bold text-foreground leading-tight">{value}</p>
    </div>
  );
}

// ── Main component ──────────────────────────────────────────────────────────

export default function LotesPage({ cultura, calc, onCalcChange, onLoteAdded, autoOpenForm = false, propriedadeId = null, espEstacaInicial = '', geoInicial = null }) {
  const isCampo = cultura.tipo === 'campo';
  const cor = cultura.cor;
  const temMetodos = !!(cultura.metodosPropagacao?.length);
  const defaultMetodo = temMetodos ? cultura.metodosPropagacao[0].key : null;

  const [showForm, setShowForm]                 = useState(autoOpenForm);
  const [nome, setNome]                         = useState('');
  const [dataPlantio, setDataPlantio]           = useState(today);
  const [usaMudas, setUsaMudas]                 = useState(false);
  const [metodoPropagacao, setMetodoPropagacao] = useState(defaultMetodo);
  const [saving, setSaving]                     = useState(false);
  const [soloData, setSoloData]                 = useState({ ativo: false, tipoSolo: '', analise: {} });
  const [numLinhas, setNumLinhas]               = useState('');
  const [espEstaca, setEspEstaca]               = useState(espEstacaInicial);
  const [showMapa, setShowMapa]                 = useState(false);
  const [geoDemarcado, setGeoDemarcado]         = useState(geoInicial); // área demarcada no mapa (opcional)

  const calcValores = {
    comprimento: calc.comprimento,
    largura: calc.largura,
    areaHa: calc.area,
    espacamentoLinhas: calc.linhas,
    espacamentoPlantas: calc.plantas,
    entreLinhasDupla: calc.dupla,
    numLinhas,
    espEstaca: espEstaca || (cultura.espaldeira?.espacamentoMourao ?? ''),
  };
  const dim = calcularPlantas(cultura, calcValores);
  const fmtDec = (n) => (Number.isFinite(parseFloat(n)) ? parseFloat(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—');
  const fmtNum = (n) => (n == null || !isFinite(n) ? '—' : Math.round(n).toLocaleString('pt-BR'));

  const metodoObj = temMetodos
    ? cultura.metodosPropagacao.find(m => m.key === metodoPropagacao) || cultura.metodosPropagacao[0]
    : null;
  const diasViveiro = metodoObj?.diasViveiro ?? (usaMudas ? 15 : 0);
  const temViveiroAtual = diasViveiro > 0;

  const precisaSaquinho = metodoObj?.saquinho && diasViveiro > 0;
  const qtdSaquinhos    = precisaSaquinho ? Math.ceil(dim.totalPlantas * 1.15) : null;

  const handleSalvar = async () => {
    if (!nome.trim()) return;

    // Validação de dimensões (o atributo HTML min não é confiável no Android WebView)
    if (isCampo) {
      const area = parseFloat(calc.area);
      if (!area || area <= 0) {
        alert('Informe uma área válida (maior que zero).');
        return;
      }
    } else {
      const comp = parseFloat(calc.comprimento);
      const larg = parseFloat(calc.largura);
      if (!comp || comp <= 0 || !larg || larg <= 0) {
        alert('Informe dimensões válidas para o canteiro (maiores que zero).');
        return;
      }
    }

    // Validação do número de plantas calculado
    if (dim.totalPlantas === 0) {
      alert('O espaçamento informado resulta em zero plantas. Verifique as dimensões e o espaçamento.');
      return;
    }

    // data_plantio obrigatória
    if (!dataPlantio) {
      alert('Informe a data de plantio.');
      return;
    }

    setSaving(true);

    const areaHaNum = parseFloat(calc.area) || 1;
    // If viveiro method: no field planting yet (area_plantada_ha = 0)
    const areaPlanNum = temViveiroAtual ? 0 : null;

    const payload = {
      cultura_id: cultura.id,
      nome: nome.trim(),
      data_plantio: dataPlantio,
      espacamento_linhas: parseFloat(calc.linhas) || (isCampo ? cultura.espacamento.linhas : cultura.canteiro.espacamentoLinhas),
      espacamento_plantas: parseFloat(calc.plantas) || (isCampo ? cultura.espacamento.plantas : cultura.canteiro.espacamentoPlantas),
      total_plantas: dim.totalPlantas,
      espacamento_fileira_dupla: dim.fileiraDupla ? dim.entreDupla : null,
      metodo_propagacao: temMetodos ? metodoPropagacao : (usaMudas ? 'mudas' : 'direto'),
      // Lote único: perene e anual são o mesmo lote; a safra é um dado dentro dele.
      tipo_cultura: cultura.tipoCultura === 'perene' ? 'perene' : 'anual',
      ...(cultura.tipoCultura === 'perene' ? { safra_numero: 1, safra_inicio: dataPlantio } : {}),
      ...(propriedadeId ? { propriedade_id: propriedadeId } : {}),
      ...(areaPlanNum !== null && isCampo ? { area_plantada_ha: areaPlanNum } : {}),
      ...(isCampo
        ? { area_ha: areaHaNum }
        : {
            comprimento_m: parseFloat(calc.comprimento) || cultura.canteiro.comprimento,
            largura_m: parseFloat(calc.largura) || cultura.canteiro.largura,
          }
      ),
      // Espaldeira: nº de estacas/mourões (calculado pelas linhas × espaçamento)
      ...(cultura.espaldeira ? { estacas: dim.estacas || null } : {}),
      // Análise de solo (opcional) — alimenta a adubação/calagem do cronograma
      ...(soloData.tipoSolo ? { tipo_solo: soloData.tipoSolo } : {}),
      ...(soloData.ativo && sanitizeAnalise(soloData.analise)
        ? { analise_solo: sanitizeAnalise(soloData.analise) }
        : {}),
      // Geometria demarcada no mapa (opcional) — ativa clima/irrigação/croqui no lote
      ...(geoDemarcado ? {
        latitude: geoDemarcado.latitude ?? null,
        longitude: geoDemarcado.longitude ?? null,
        geojson: geoDemarcado.geojson ?? null,
        area_gps_ha: geoDemarcado.area_gps_ha ?? null,
      } : {}),
    };

    const novo = await registrarPlantio(payload);
    if (novo) {
      onLoteAdded(novo);
      setNome('');
      setDataPlantio(today());
      setUsaMudas(false);
      setMetodoPropagacao(defaultMetodo);
      setSoloData({ ativo: false, tipoSolo: '', analise: {} });
      setNumLinhas(''); setEspEstaca(''); setGeoDemarcado(null);
      setShowForm(false);
    }
    setSaving(false);
  };

  return (
    <div className="page-body pt-5 pb-6 space-y-4">

      {/* ── Calculadora de dimensões ── */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="section-label" style={{ color: cor }}>Dimensões</p>
          <span className="text-[12px] font-bold px-2.5 py-1 rounded-full" style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}>
            {dim.totalPlantas.toLocaleString('pt-BR')} plantas
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {isCampo ? (
            <>
              {cultura.fileiraDupla && (
                <div className="col-span-2">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Sistema de plantio</p>
                  <div className="flex gap-1 rounded-xl p-1" style={{ background: 'var(--color-neutral-200)' }}>
                    {[
                      { v: true, lbl: 'Fileira dupla' },
                      { v: false, lbl: 'Fileira simples' },
                    ].map(({ v, lbl }) => (
                      <button key={lbl} type="button"
                        onClick={() => onCalcChange(c => ({ ...c, dupla: v ? String(cultura.fileiraDupla.entreLinhas) : '0' }))}
                        className="flex-1 py-1.5 rounded-lg text-[12px] font-bold"
                        style={dim.fileiraDupla === v ? { background: 'white', color: cor, boxShadow: '0 1px 3px rgb(0 0 0 / 0.08)' } : { color: 'var(--color-neutral-500)' }}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <LabelInput label="Área" suffix="ha" value={calc.area} step="0.1" min="0.1"
                onChange={v => onCalcChange(c => ({ ...c, area: v }))} />
              <LabelInput label={dim.fileiraDupla ? 'Entre fileiras duplas (rua)' : 'Esp. Linhas'} suffix="m" value={calc.linhas} step="0.05" min="0.05"
                onChange={v => onCalcChange(c => ({ ...c, linhas: v }))} />
              {dim.fileiraDupla && (
                <LabelInput label="Entre linhas da dupla" suffix="m" value={calc.dupla} step="0.05" min="0.05"
                  onChange={v => onCalcChange(c => ({ ...c, dupla: v }))} />
              )}
              <LabelInput label="Esp. Plantas" suffix="m" value={calc.plantas} step="0.05" min="0.05"
                onChange={v => onCalcChange(c => ({ ...c, plantas: v }))} />
              <LabelInput label="Nº de linhas" suffix="un" value={numLinhas} step="1" min="1"
                onChange={setNumLinhas} />
            </>
          ) : (
            <>
              <LabelInput label="Comprimento" suffix="m" value={calc.comprimento} step="0.5" min="1"
                onChange={v => onCalcChange(c => ({ ...c, comprimento: v }))} />
              <LabelInput label="Largura" suffix="m" value={calc.largura} step="0.1" min="0.5"
                onChange={v => onCalcChange(c => ({ ...c, largura: v }))} />
              <LabelInput label="Esp. Linhas" suffix="m" value={calc.linhas} step="0.05" min="0.05"
                onChange={v => onCalcChange(c => ({ ...c, linhas: v }))} />
              <LabelInput label="Esp. Plantas" suffix="m" value={calc.plantas} step="0.05" min="0.05"
                onChange={v => onCalcChange(c => ({ ...c, plantas: v }))} />
            </>
          )}
        </div>

        {/* Demarcar a área no mapa (opcional) — só para culturas de campo (ha) */}
        {isCampo && (
          <>
            <button type="button" onClick={() => setShowMapa(true)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-bold"
              style={geoDemarcado
                ? { background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor, border: `1px solid color-mix(in srgb, ${cor} 25%, transparent)` }
                : { background: 'var(--color-accent-100)', color: 'var(--color-accent-800)', border: '1px dashed var(--color-accent-400)' }}>
              <MapPin size={13} />
              {geoDemarcado
                ? `Área demarcada: ${Number(geoDemarcado.area_gps_ha).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ha — editar`
                : 'Ou demarcar a área no mapa (GPS)'}
            </button>
            {geoDemarcado?.geojson && geojsonToPoints(geoDemarcado.geojson).length >= 3 && (
              <TalhaoMapPreview geojson={geoDemarcado.geojson} areaHa={geoDemarcado.area_gps_ha} cor={cor} height={130} />
            )}
          </>
        )}

        {!isCampo && dim.linhas !== undefined && (
          <p className="text-[11px] text-muted-foreground">
            {dim.linhas} linhas × {dim.porLinha} plantas — {dim.area?.toFixed(1)} m²
          </p>
        )}
        {isCampo && dim.numLinhas !== undefined && (
          <p className="text-[11px] text-muted-foreground">
            {dim.fileiraDupla
              ? <>{fmtNum(dim.numFileirasDuplas)} fileiras duplas ({fmtNum(dim.numLinhas)} linhas) × ~{fmtNum(dim.comprimentoLinha)} m · {fmtNum(dim.plantasPorLinha)} pl/linha</>
              : <>{fmtNum(dim.numLinhas)} linhas × ~{fmtNum(dim.comprimentoLinha)} m · {fmtNum(dim.plantasPorLinha)} pl/linha</>}
            {' · '}{fmtNum(dim.plantasPorHa)} plantas/ha
          </p>
        )}
        {isCampo && dim.fileiraDupla && (
          <p className="text-[11px] text-muted-foreground -mt-1">
            Fileira dupla: 2 × 10.000 ÷ (({fmtDec(calc.linhas)} + {fmtDec(calc.dupla)}) × {fmtDec(calc.plantas)}) = {fmtNum(dim.plantasPorHa)} plantas/ha
          </p>
        )}

        {cultura.espaldeira && (
          <div className="rounded-xl p-3" style={{ background: `color-mix(in srgb, ${cor} 3%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 13%, transparent)` }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-base">🪵</span>
              <p className="text-[11px] font-bold" style={{ color: cor }}>Espaldeira — estacas/mourões</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LabelInput label="Esp. estacas" suffix="m" value={espEstaca} step="0.5" min="1"
                onChange={setEspEstaca} />
            </div>
            <p className="text-[13px] font-bold mt-2" style={{ color: cor }}>
              {fmtNum(dim.estacas)} estacas
              <span className="font-normal text-muted-foreground"> ({fmtNum(dim.numLinhas)} linhas · 1 a cada {parseFloat(espEstaca) || cultura.espaldeira.espacamentoMourao || 5} m)</span>
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Padrão: 1 mourão a cada {cultura.espaldeira.espacamentoMourao || 5} m ({cultura.espaldeira.espacamento}).
            </p>
          </div>
        )}

        {isCampo && precisaSaquinho && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-[11px]"
            style={{ background: `color-mix(in srgb, ${cor} 3%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 13%, transparent)` }}>
            <span className="text-base">🪣</span>
            <div>
              <span className="font-bold text-foreground">{qtdSaquinhos?.toLocaleString('pt-BR')} saquinhos</span>
              <span className="text-muted-foreground ml-1">a preparar (+ 15% reserva)</span>
            </div>
          </div>
        )}
      </div>

      {/* ── Adicionar novo lote (BAIXO, dropdown) ── */}
      <AnimatePresence mode="wait">
        {!showForm ? (
          <motion.button
            key="btn"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowForm(true)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-[13px] font-semibold transition-all active:scale-[0.98]"
            style={{ background: `color-mix(in srgb, ${cor} 7%, transparent)`, color: cor, border: `1.5px dashed color-mix(in srgb, ${cor} 33%, transparent)` }}
          >
            <Plus size={15} />
            Registrar novo lote
          </motion.button>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div className="card p-4 space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-bold text-foreground">Novo lote</p>
                <button onClick={() => setShowForm(false)}
                  className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">
                  Cancelar
                </button>
              </div>

              {/* Nome */}
              <input
                type="text"
                placeholder="Nome do lote (ex: Acerola Leste A)"
                value={nome}
                onChange={e => setNome(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-[13px] outline-none"
                style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-neutral-200)' }}
              />

              {/* Método de propagação */}
              {temMetodos ? (
                <PropagacaoSelector
                  metodos={cultura.metodosPropagacao}
                  selected={metodoPropagacao}
                  onChange={setMetodoPropagacao}
                  cor={cor}
                />
              ) : cultura.suportaMudas ? (
                <div className="flex items-center justify-between py-1">
                  <span className="text-[12px] font-semibold text-foreground">Tipo de plantio</span>
                  <div className="flex rounded-xl overflow-hidden" style={{ background: 'var(--color-neutral-200)' }}>
                    <button type="button" onClick={() => setUsaMudas(false)}
                      className="px-3 py-1.5 text-[11px] font-semibold rounded-xl transition-all"
                      style={!usaMudas ? { background: cor, color: '#fff' } : { color: 'var(--color-neutral-500)' }}>
                      Direto
                    </button>
                    <button type="button" onClick={() => setUsaMudas(true)}
                      className="px-3 py-1.5 text-[11px] font-semibold rounded-xl transition-all"
                      style={usaMudas ? { background: cor, color: '#fff' } : { color: 'var(--color-neutral-500)' }}>
                      Mudas
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Aviso: sem plantio no campo ainda */}
              {temViveiroAtual && (
                <div className="flex items-start gap-1.5 px-3 py-2 rounded-xl text-[11px]"
                  style={{ background: 'var(--color-amber-50)', border: '1px solid var(--color-amber-200)' }}>
                  <span className="text-base leading-none">⏳</span>
                  <span className="text-muted-foreground">
                    Com este método, <strong>o campo ainda não terá plantas</strong>. O cronograma começa pelo viveiro ({diasViveiro} dias). O plantio no campo será registrado após o transplante.
                  </span>
                </div>
              )}

              {/* Data de início */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                  {diasViveiro > 0 ? 'Data de início no viveiro' : 'Data do plantio'}
                </label>
                <input
                  type="date"
                  value={dataPlantio}
                  onChange={e => setDataPlantio(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl text-[13px] outline-none"
                  style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-neutral-200)' }}
                />
                {diasViveiro > 0 && dataPlantio && (
                  <p className="text-[11px] text-muted-foreground">
                    📅 Transplante ao campo previsto: <strong>{addDays(dataPlantio, diasViveiro)}</strong>
                  </p>
                )}
              </div>

              {/* Análise de solo (opcional) */}
              <AnaliseSoloForm cultura={cultura} cor={cor} onChange={setSoloData} />

              {/* Resumo */}
              <div className="rounded-xl p-3 text-[11px]" style={{ background: `color-mix(in srgb, ${cor} 4%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 13%, transparent)` }}>
                <p className="font-semibold mb-1" style={{ color: cor }}>Resumo</p>
                <p className="text-muted-foreground">
                  {isCampo
                    ? `${calc.area} ha · ${dim.totalPlantas.toLocaleString('pt-BR')} plantas`
                    : `${calc.comprimento}×${calc.largura} m · ${dim.totalPlantas.toLocaleString('pt-BR')} plantas`
                  }
                </p>
                {metodoObj && (
                  <p className="text-muted-foreground mt-0.5">
                    {metodoObj.label}
                    {diasViveiro > 0 ? ` · ${diasViveiro} dias viveiro` : ''}
                    {qtdSaquinhos ? ` · ${qtdSaquinhos.toLocaleString('pt-BR')} saquinhos` : ''}
                  </p>
                )}
              </div>

              <button
                onClick={handleSalvar}
                disabled={saving || !nome.trim()}
                className="w-full py-2.5 rounded-xl text-[12px] font-semibold text-white transition-opacity disabled:opacity-50"
                style={{ background: cor }}
              >
                {saving ? 'Salvando…' : 'Salvar Lote'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showMapa && (
        <TalhaoMapEditor
          captureOnly
          talhao={{ nome: nome || cultura.nome, ...(geoDemarcado || {}) }}
          onClose={() => setShowMapa(false)}
          onSaved={(payload) => {
            setGeoDemarcado({
              latitude: payload.latitude, longitude: payload.longitude,
              geojson: payload.geojson, area_gps_ha: payload.area_gps_ha,
            });
            if (payload.area_ha != null) onCalcChange(c => ({ ...c, area: payload.area_ha }));
          }}
        />
      )}
    </div>
  );
}
