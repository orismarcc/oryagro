import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CalendarDays, X, DollarSign, CheckCircle2, AlertCircle, Wheat, TrendingUp } from 'lucide-react';
import { CULTURAS } from '../data/culturas';
import { loadTodosLotes } from '../hooks/useSupabaseSync';
import { loadColheitas } from '../hooks/useProducaoRegistros';
import { cacheGet, cacheSet } from '../hooks/useOfflineCache';
import { supabase } from '../lib/supabase';
import { updateParcela } from '../hooks/useCompradores';
import { STATUS, getCategoria, loadAtividadesPorLotes, concluirLancamento, hojeLocalISO } from '../hooks/useAtividades';
import { useAnotar } from '../context/AnotarContext';
import { useToast } from '../context/ToastContext';
import CalendarioMes, { CabecalhoDia } from './agenda/CalendarioMes';
import {
  inicioDoMes, chaveMes, estadoDoLancamento, agruparPorDia, contarEstados, diasDoMesComEventos, rotuloDia,
} from '../lib/calendario';

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function formatDatePtBR(iso) {
  if (!iso) return '';
  const [y, m, day] = iso.split('-');
  return `${day}/${m}/${y}`;
}

const TIPO_COLOR = {
  plantio:    'var(--color-accent-600)',
  adubo:      'var(--color-orange-500)',
  foliar:     'var(--color-teal-600)',
  colheita:   'var(--color-violet-600)',
  manejo:     'var(--color-neutral-500)',
  especial:   'var(--color-red-600)',
  aplicacao:  'var(--color-orange-700)',
  financeiro: 'var(--color-blue-600)',
};

const TIPO_LABEL = {
  plantio: 'Plantio', adubo: 'Adubação', foliar: 'Foliar',
  colheita: 'Colheita', manejo: 'Manejo', especial: 'Especial',
  aplicacao: 'Aplicação',
};

function cacheGetTimestamp(key) {
  try {
    const raw = localStorage.getItem('offline_cache_' + key);
    if (!raw) return null;
    return JSON.parse(raw).ts || null;
  } catch { return null; }
}

/**
 * Converte os LANÇAMENTOS do produtor (cronograma_atividades) em atividades do
 * calendário. O sistema não prevê mais nada: o que aparece aqui é o que foi
 * registrado como realizado ou agendado no lote (LotePage → Cronograma).
 *
 * @param {object} lote
 * @param {object} cultura
 * @param {Array}  rows — linhas cruas de cronograma_atividades desse lote
 */
function getAtividadesLote(lote, cultura, rows = []) {
  if (!cultura) return [];

  return (rows || [])
    .filter(r => r.status !== 'removida')
    .map(r => {
      const agendado = r.status === STATUS.AGENDADO;
      const data = agendado ? r.data_prevista : (r.data_execucao || r.data_prevista);
      if (!data) return null;
      const cat = getCategoria(r.categoria);
      const dose = [r.quantidade, r.unidade].filter(Boolean).join(' ').trim();
      return {
        id: r.id,
        loteId: lote.id,
        loteNome: lote.nome,
        culturaId: cultura.id,
        culturaNome: cultura.nome,
        culturaEmoji: cat.emoji || cultura.emoji,
        culturaCor: cultura.cor,
        data,
        dataPlanejada: r.data_prevista || null,
        etapa: r.etapa || cat.label,
        produto: r.produto || '',
        dose,
        observacao: r.observacao || '',
        categoria: r.categoria,
        tipo: r.tipo || cat.tipo || 'manejo',
        agendado,
        done: !agendado,
        raw: r,
      };
    })
    .filter(Boolean);
}

/** AtividadeCard — clickable to open popup */
function AtividadeCard({ ativ, isHoje, onClick }) {
  const cor = ativ.done ? 'var(--color-accent-600)' : (TIPO_COLOR[ativ.tipo] || 'var(--color-neutral-500)');
  const dataDiferente = ativ.done && ativ.dataPlanejada && ativ.data !== ativ.dataPlanejada;
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      onClick={onClick}
      className="flex items-start gap-3 p-3 rounded-xl mb-2 cursor-pointer active:scale-[0.98] transition-transform"
      style={{
        background: ativ.done ? 'var(--color-accent-50)' : (isHoje ? `color-mix(in srgb, ${cor} 6%, transparent)` : 'white'),
        border: `1px solid ${ativ.done ? 'var(--color-accent-200)' : (isHoje ? `color-mix(in srgb, ${cor} 25%, transparent)` : 'var(--color-neutral-200)')}`,
        opacity: ativ.done ? 0.75 : 1,
      }}
    >
      <div className="w-8 h-8 rounded-lg flex items-center justify-center text-base flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${ativ.culturaCor || 'var(--color-accent-600)'} 8%, transparent)` }}>
        {ativ.done ? '✓' : ativ.culturaEmoji}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-[12px] font-bold ${ativ.done ? 'line-through text-neutral-400' : 'text-foreground'}`}>{ativ.etapa}</span>
          {!ativ.done && (
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
              style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}>
              {TIPO_LABEL[ativ.tipo] || ativ.tipo}
            </span>
          )}
          {ativ.done && (
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
              style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-600)' }}>
              ✓ realizado
            </span>
          )}
          {ativ.estado === 'atrasado' && (
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
              style={{ background: 'var(--color-red-100)', color: 'var(--color-red-600)' }}>
              atrasado
            </span>
          )}
          {ativ.estado === 'agendado' && (
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
              style={{ background: 'var(--color-blue-50)', color: 'var(--color-blue-600)' }}>
              agendado
            </span>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          {ativ.loteNome} · {ativ.culturaNome}
          {ativ.produto && ativ.produto !== '—' ? ` · ${ativ.produto}` : ''}
        </p>
        {dataDiferente && (
          <p className="text-[10px] text-blue-500 mt-0.5">
            Agendado: {ativ.dataPlanejada.split('-').reverse().join('/')} → Realizado: {ativ.data.split('-').reverse().join('/')}
          </p>
        )}
        {ativ.dose && ativ.dose !== '—' && (
          <p className="text-[10px] text-muted-foreground">{ativ.dose}</p>
        )}
      </div>
    </motion.div>
  );
}

/** Step detail bottom-sheet popup */
function AtividadePopup({ ativ, onClose, onConcluir, onEditar, concluindo }) {
  const cor = TIPO_COLOR[ativ.tipo] || 'var(--color-neutral-500)';

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/40"
      />
      {/* Bottom sheet */}
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        className="fixed bottom-0 left-0 right-0 z-[60] rounded-t-2xl bg-white max-h-[80vh] overflow-y-auto p-5"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: 'var(--color-neutral-200)' }}
        >
          <X size={16} color="var(--color-neutral-600)" />
        </button>

        {/* Emoji + etapa */}
        <div className="flex items-center gap-3 mb-4 pr-10">
          <span style={{ fontSize: '2.5rem', lineHeight: 1 }}>{ativ.culturaEmoji}</span>
          <div>
            <p className="text-[18px] font-extrabold text-foreground leading-tight">{ativ.etapa}</p>
            <span
              className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mt-1"
              style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}
            >
              {TIPO_LABEL[ativ.tipo] || ativ.tipo}
            </span>
          </div>
        </div>

        {/* Info rows */}
        <div className="space-y-2.5 mb-4">
          <InfoRow label="Lote" value={ativ.loteNome} />
          <InfoRow label="Cultura" value={ativ.culturaNome} />
          {ativ.dataPlanejada && (
            <InfoRow label="Data agendada" value={formatDatePtBR(ativ.dataPlanejada)} />
          )}
          {ativ.done && ativ.data && (
            <InfoRow label="Data realizada" value={formatDatePtBR(ativ.data)} />
          )}
          {ativ.produto && ativ.produto !== '—' && (
            <InfoRow label="Produto" value={ativ.produto} />
          )}
          {ativ.dose && ativ.dose !== '—' && (
            <InfoRow label="Quantidade" value={ativ.dose} />
          )}
        </div>

        {/* Observação do produtor (se houver) */}
        {ativ.observacao && (
          <div className="rounded-xl p-3.5 mb-4"
            style={{ background: `color-mix(in srgb, ${cor} 5%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 15%, transparent)` }}>
            <p className="text-[12px] text-foreground leading-relaxed">{ativ.observacao}</p>
          </div>
        )}

        {/* Status badge */}
        {ativ.done ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl"
            style={{ background: 'var(--color-accent-100)' }}>
            <span className="text-[13px] font-bold text-accent-700">✓ Registrado como realizado</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl"
            style={{ background: `color-mix(in srgb, ${cor} 6%, transparent)` }}>
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cor }} />
            <span className="text-[12px] font-semibold" style={{ color: cor }}>Agendado — ainda não realizado</span>
          </div>
        )}

        {/* Ações — direto daqui, sem abrir o lote */}
        {ativ.raw && (
          <div className="flex gap-2 mt-4" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
            {ativ.agendado && onConcluir && (
              <button onClick={() => onConcluir(ativ)} disabled={concluindo}
                className="flex-1 py-3 rounded-xl text-[13px] font-bold text-white disabled:opacity-50"
                style={{ background: 'var(--color-accent-700)' }}>
                {concluindo ? 'Salvando…' : '✓ Marcar como feito'}
              </button>
            )}
            {onEditar && (
              <button onClick={() => onEditar(ativ)}
                className="flex-1 py-3 rounded-xl text-[13px] font-bold"
                style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-600)' }}>
                Editar
              </button>
            )}
          </div>
        )}
      </motion.div>
    </>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[11px] text-muted-foreground w-28 flex-shrink-0">{label}</span>
      <span className="text-[13px] font-semibold text-foreground">{value}</span>
    </div>
  );
}

/** Sumário mensal — card abaixo do grid */
function SumarioMensal({ monthStart, atividadesPorDia, today, colheitaEventos, lotes }) {
  const m = monthStart.getMonth();
  const y = monthStart.getFullYear();

  // Collect all activities in the month (excl. parcelas financeiras)
  const atvsDoMes = useMemo(() => {
    const result = [];
    Object.entries(atividadesPorDia).forEach(([iso, arr]) => {
      const d = new Date(iso + 'T12:00:00');
      if (d.getMonth() !== m || d.getFullYear() !== y) return;
      arr.forEach(a => { if (!a.isParcela) result.push(a); });
    });
    return result;
  }, [atividadesPorDia, m, y]);

  const total      = atvsDoMes.length;
  const concluidas = atvsDoMes.filter(a => a.done).length;
  const atrasadas  = atvsDoMes.filter(a => !a.done && a.dataPlanejada && a.dataPlanejada < today).length;

  // Kg colhido no mês (producao_registros, via loadColheitas)
  const colheitaKg = useMemo(() => {
    return (colheitaEventos || []).reduce((sum, ev) => {
      if (!ev.data) return sum;
      const d = new Date(ev.data + 'T12:00:00');
      if (d.getMonth() !== m || d.getFullYear() !== y) return sum;
      return sum + (ev.quantidade_kg || 0);
    }, 0);
  }, [colheitaEventos, m, y]);

  // Estimated revenue: for each lote that had a harvest event this month,
  // use its cultura's venda.precoUnitario (per kg where unidade='kg', else skip)
  const receitaEstimada = useMemo(() => {
    if (!colheitaEventos || !lotes) return 0;
    const loteById = Object.fromEntries(lotes.map(l => [l.id, l]));
    return (colheitaEventos).reduce((sum, ev) => {
      if (!ev.data) return sum;
      const d = new Date(ev.data + 'T12:00:00');
      if (d.getMonth() !== m || d.getFullYear() !== y) return sum;
      const kg = ev.quantidade_kg || 0;
      if (!kg) return sum;
      const lote = loteById[ev.plantio_id];
      if (!lote) return sum;
      const cultura = CULTURAS[lote.cultura_id];
      const preco = cultura?.venda?.precoUnitario || 0;
      return sum + kg * preco;
    }, 0);
  }, [colheitaEventos, lotes, m, y]);

  if (total === 0 && colheitaKg === 0) return null;

  return (
    <div
      className="mt-5 rounded-2xl p-4"
      style={{ background: 'var(--color-accent-50)', border: '1px solid var(--color-accent-200)' }}
    >
      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
        Resumo do mês
      </p>
      <div className="grid grid-cols-2 gap-3">
        {/* Atividades */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--color-neutral-200)' }}>
            <CalendarDays size={14} color="var(--color-neutral-600)" />
          </div>
          <div>
            <p className="text-[18px] font-extrabold text-foreground leading-none">{total}</p>
            <p className="text-[10px] text-muted-foreground">atividade{total !== 1 ? 's' : ''}</p>
          </div>
        </div>
        {/* Concluídas */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--color-accent-100)' }}>
            <CheckCircle2 size={14} color="var(--color-accent-600)" />
          </div>
          <div>
            <p className="text-[18px] font-extrabold leading-none" style={{ color: 'var(--color-accent-600)' }}>{concluidas}</p>
            <p className="text-[10px] text-muted-foreground">concluída{concluidas !== 1 ? 's' : ''}</p>
          </div>
        </div>
        {/* Atrasadas */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: atrasadas > 0 ? 'var(--color-red-100)' : 'var(--color-neutral-200)' }}>
            <AlertCircle size={14} color={atrasadas > 0 ? 'var(--color-red-600)' : 'var(--color-neutral-500)'} />
          </div>
          <div>
            <p className="text-[18px] font-extrabold leading-none"
              style={{ color: atrasadas > 0 ? 'var(--color-red-600)' : 'var(--color-neutral-500)' }}>{atrasadas}</p>
            <p className="text-[10px] text-muted-foreground">atrasada{atrasadas !== 1 ? 's' : ''}</p>
          </div>
        </div>
        {/* Colheita kg */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--color-violet-100)' }}>
            <Wheat size={14} color="var(--color-violet-600)" />
          </div>
          <div>
            <p className="text-[18px] font-extrabold leading-none" style={{ color: 'var(--color-violet-600)' }}>
              {colheitaKg > 0 ? (colheitaKg % 1 === 0 ? colheitaKg : colheitaKg.toFixed(1)) : '—'}
            </p>
            <p className="text-[10px] text-muted-foreground">kg colhidos</p>
          </div>
        </div>
      </div>

      {/* Receita estimada — full width row */}
      {receitaEstimada > 0 && (
        <div className="mt-3 pt-3 flex items-center gap-2.5"
          style={{ borderTop: '1px solid var(--color-accent-200)' }}>
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--color-blue-100)' }}>
            <TrendingUp size={14} color="var(--color-blue-600)" />
          </div>
          <div className="flex-1">
            <p className="text-[11px] text-muted-foreground">Receita estimada (colheitas registradas)</p>
            <p className="text-[16px] font-extrabold leading-none mt-0.5" style={{ color: 'var(--color-blue-600)' }}>
              {receitaEstimada.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CalendarioPage() {
  const { anotar, versao, avisarMudanca } = useAnotar();
  const toast = useToast();
  const [atividadesPorLote, setAtividadesPorLote] = useState({});
  const [concluindo, setConcluindo] = useState(false);
  const [monthStart, setMonthStart] = useState(() => inicioDoMes(new Date()));
  const [selectedDay, setSelectedDay] = useState(null);
  const [popupAtiv, setPopupAtiv] = useState(null);
  const [popupParcela, setPopupParcela] = useState(null);
  const [lotes, setLotes] = useState([]);
  const [parcelas, setParcelas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagandoParcela, setPagandoParcela] = useState(false);
  const [cacheTimestamp, setCacheTimestamp] = useState(null);
  const [colheitaEventos, setColheitaEventos] = useState([]);

  const CACHE_KEY = 'calendario_lotes';

  useEffect(() => {
    // 1. Exibe cache imediatamente se disponível
    const cached = cacheGet(CACHE_KEY);
    if (cached) {
      setLotes(cached);
      setLoading(false);
      setCacheTimestamp(cacheGetTimestamp(CACHE_KEY));
    }

    // 2. Busca dados frescos em background
    loadTodosLotes(100)
      .then(data => {
        setLotes(data);
        cacheSet(CACHE_KEY, data);
        setCacheTimestamp(Date.now());
        setLoading(false);
      })
      .catch(() => {
        // Sem internet e sem cache — mantém tela de loading
        if (!cached) setLoading(false);
      });

    // 3. Colheitas para o resumo do mês
    loadColheitas().then(evs => setColheitaEventos(evs)).catch(() => {});
  }, []);

  // ── Lançamentos do cronograma (Supabase é a fonte da verdade) ──────────────
  // O calendário mostra o que o produtor registrou/agendou — nada é previsto.
  const loteIds = useMemo(() => lotes.map(l => l.id), [lotes]);
  const loteKey = loteIds.join(',');
  useEffect(() => {
    let cancel = false;
    loadAtividadesPorLotes(loteKey ? loteKey.split(',') : []).then(rows => {
      if (cancel || !rows) return;  // falha de leitura: mantém o que já está na tela
      const g = {};
      rows.forEach(r => { (g[r.plantio_id] = g[r.plantio_id] || []).push(r); });
      setAtividadesPorLote(g);
    });
    return () => { cancel = true; };
  }, [loteKey, versao]);

  const concluirAtiv = async (ativ) => {
    setConcluindo(true);
    try {
      const r = await concluirLancamento(ativ.raw, hojeLocalISO());
      if (!r) { toast.error('Não foi possível marcar como feito.'); return; }
      toast.success('Feito! ✓');
      setPopupAtiv(null);
      avisarMudanca();
    } finally {
      setConcluindo(false);
    }
  };
  const editarAtiv = (ativ) => { setPopupAtiv(null); anotar({ editar: ativ.raw }); };
  const agendarDia = (dia) => anotar({ data: dia, agendado: dia > hojeLocalISO() });

  // Parcelas a receber do mês visível (com folga de um mês para cada lado)
  const loadParcelas = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const inicio = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1);
    const fim    = new Date(monthStart.getFullYear(), monthStart.getMonth() + 2, 0);
    const { data } = await supabase
      .from('venda_parcelas')
      .select('*, venda:vendas(plantio_id, comprador:compradores(nome))')
      .eq('user_id', user.id)
      .eq('status', 'pendente')
      .gte('data_vencimento', isoDate(inicio))
      .lte('data_vencimento', isoDate(fim))
      .order('data_vencimento', { ascending: true });
    setParcelas(data || []);
  }, [monthStart]);

  useEffect(() => { loadParcelas(); }, [loadParcelas]);

  const handleMarcarPago = async (parcela) => {
    setPagandoParcela(true);
    const hoje = isoDate(new Date());
    await updateParcela(parcela.id, { status: 'pago', dataPagamento: hoje });
    setParcelas(prev => prev.filter(p => p.id !== parcela.id));
    setPopupParcela(null);
    setPagandoParcela(false);
  };

  const today = isoDate(new Date());

  // Eventos do calendário: lançamentos dos lotes + parcelas a receber
  const atividadesPorDia = useMemo(() => {
    const eventos = [];
    lotes.forEach(lote => {
      const cultura = CULTURAS[lote.cultura_id];
      if (!cultura) return;
      getAtividadesLote(lote, cultura, atividadesPorLote[lote.id])
        .forEach(a => eventos.push({ ...a, estado: estadoDoLancamento(a, today) }));
    });
    parcelas.forEach(p => {
      const compradorNome = p.venda?.comprador?.nome || 'Comprador';
      eventos.push({
        id:            `parcela-${p.id}`,
        tipo:          'financeiro',
        estado:        'financeiro',
        etapa:         `Parcela ${p.numero_parcela} — ${compradorNome}`,
        data:          p.data_vencimento,
        dataPlanejada: p.data_vencimento,
        done:          false,
        isParcela:     true,
        parcelaObj:    p,
        valor:         p.valor,
        compradorNome,
      });
    });
    return agruparPorDia(eventos);
  }, [lotes, atividadesPorLote, parcelas, today]);

  const diasDoMes = diasDoMesComEventos(atividadesPorDia, monthStart);
  const resumo = contarEstados(diasDoMes.flatMap(d => d.eventos));
  const diaAberto = selectedDay && selectedDay.slice(0, 7) === chaveMes(monthStart) ? selectedDay : null;
  const listaDias = diaAberto ? [{ iso: diaAberto, eventos: atividadesPorDia[diaAberto] || [] }] : diasDoMes;

  const mudarMes = (m) => { setMonthStart(m); setSelectedDay(null); };
  const abrir = (a) => (a.isParcela ? setPopupParcela(a.parcelaObj) : setPopupAtiv(a));

  const cacheAge = cacheTimestamp ? Date.now() - cacheTimestamp : null;
  const isDadosCache = cacheAge !== null && cacheAge > 60 * 60 * 1000; // > 1h

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="gradient-hero px-5 pb-5" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <p className="text-white/55 text-xs font-semibold uppercase tracking-widest mb-1">Agenda</p>
        <h1 className="font-display text-white text-2xl font-extrabold leading-tight">Calendário</h1>
        <div className="flex items-center gap-3 mt-2 text-[11.5px] font-semibold">
          {resumo.atrasado > 0 && <span style={{ color: 'var(--color-red-300)' }}>{resumo.atrasado} atrasado{resumo.atrasado !== 1 ? 's' : ''}</span>}
          <span className="text-white/75">{resumo.agendado} agendado{resumo.agendado !== 1 ? 's' : ''}</span>
          <span className="text-white/55">{resumo.feito} feito{resumo.feito !== 1 ? 's' : ''} no mês</span>
        </div>
        {isDadosCache && (
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold mt-3 w-fit"
            style={{ background: 'var(--color-amber-100)', color: 'var(--color-amber-700)', border: '1px solid color-mix(in srgb, var(--color-amber-500) 25%, transparent)' }}
          >
            <span>⏱</span>
            Dados do cache · atualizado {Math.round(cacheAge / 3600000)}h atrás
          </div>
        )}
      </div>

      {/* Conteúdo */}
      <div className="page-body pt-4 pb-32">
        {loading ? (
          <div className="space-y-3 mt-2">
            {[1, 2, 3].map(i => <div key={i} className="h-16 rounded-xl bg-muted animate-pulse" />)}
          </div>
        ) : lotes.length === 0 ? (
          <div className="text-center py-16">
            <CalendarDays size={36} className="mx-auto mb-3 text-muted-foreground opacity-40" />
            <p className="text-[13px] text-muted-foreground">Nenhum lote cadastrado ainda.</p>
            <p className="text-[11px] text-muted-foreground mt-1">Adicione um lote na tela Início para ver o calendário.</p>
          </div>
        ) : (
          <>
            <CalendarioMes
              mes={monthStart}
              onMudarMes={mudarMes}
              porDia={atividadesPorDia}
              hoje={today}
              diaSelecionado={diaAberto}
              onSelecionarDia={setSelectedDay}
              legenda={parcelas.length ? ['atrasado', 'agendado', 'financeiro', 'feito'] : ['atrasado', 'agendado', 'feito']}
            />

            {/* Lista: o dia tocado, ou o mês inteiro agrupado por dia */}
            <div className="flex items-center justify-between mt-5 mb-2">
              <p className="section-label">{diaAberto ? 'Dia selecionado' : 'Neste mês'}</p>
              {diaAberto && (
                <button onClick={() => setSelectedDay(null)} className="text-[11.5px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
                  Ver o mês todo
                </button>
              )}
            </div>

            {diaAberto && (
              <button onClick={() => agendarDia(diaAberto)}
                className="w-full mb-3 py-2.5 rounded-xl text-[12px] font-bold border border-dashed"
                style={{ borderColor: 'color-mix(in srgb, var(--color-accent-700) 50%, transparent)', color: 'var(--color-accent-700)', background: 'color-mix(in srgb, var(--color-accent-700) 5%, transparent)' }}>
                {diaAberto > today ? '+ Agendar neste dia' : '+ Anotar neste dia'}
              </button>
            )}

            {listaDias.every(d => !d.eventos.length) ? (
              <p className="text-[12px] text-muted-foreground text-center py-6">
                {diaAberto ? 'Nada registrado neste dia.' : 'Nada registrado ou agendado neste mês.'}
              </p>
            ) : (
              <div className="ml-1.5 pl-4" style={{ borderLeft: '2px solid var(--color-neutral-200)' }}>
                {listaDias.map(d => (
                  <div key={d.iso} className="mb-4">
                    <CabecalhoDia rotulo={rotuloDia(d.iso)} eHoje={d.iso === today} passado={d.iso < today}
                      total={`${d.eventos.length} ${d.eventos.length === 1 ? 'item' : 'itens'}`} />
                    {d.eventos.map(a => (
                      <AtividadeCard key={a.id} ativ={a} isHoje={d.iso === today} onClick={() => abrir(a)} />
                    ))}
                  </div>
                ))}
              </div>
            )}

            <SumarioMensal
              monthStart={monthStart}
              atividadesPorDia={atividadesPorDia}
              today={today}
              colheitaEventos={colheitaEventos}
              lotes={lotes}
            />
          </>
        )}
      </div>

      {/* Step detail popup */}
      <AnimatePresence>
        {popupAtiv && (
          <AtividadePopup ativ={popupAtiv} onClose={() => setPopupAtiv(null)}
            onConcluir={concluirAtiv} onEditar={editarAtiv} concluindo={concluindo} />
        )}
      </AnimatePresence>

      {/* Parcela payment popup */}
      <AnimatePresence>
        {popupParcela && (
          <>
            <motion.div
              key="parcela-backdrop"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setPopupParcela(null)}
              className="fixed inset-0 z-50 bg-black/40"
            />
            <motion.div
              key="parcela-sheet"
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed bottom-0 left-0 right-0 z-[60] rounded-t-2xl bg-white p-5"
            >
              <button
                onClick={() => setPopupParcela(null)}
                className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--color-neutral-200)' }}
              ><X size={16} color="var(--color-neutral-600)" /></button>

              <div className="flex items-center gap-3 mb-4 pr-10">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center"
                  style={{ background: 'var(--color-blue-100)' }}>
                  <DollarSign size={20} color="var(--color-blue-600)" />
                </div>
                <div>
                  <p className="text-[18px] font-extrabold text-foreground leading-tight">
                    Parcela {popupParcela.numero_parcela}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {popupParcela.venda?.comprador?.nome || 'Comprador não vinculado'}
                  </p>
                </div>
              </div>

              <div className="space-y-2 mb-5">
                <InfoRow label="Valor" value={popupParcela.valor?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} />
                <InfoRow label="Vencimento" value={formatDatePtBR(popupParcela.data_vencimento)} />
                <InfoRow label="Status" value={popupParcela.data_vencimento < isoDate(new Date()) ? '⚠️ Vencida' : '⏳ Pendente'} />
              </div>

              <button
                onClick={() => handleMarcarPago(popupParcela)}
                disabled={pagandoParcela}
                className="w-full py-3 rounded-2xl text-white font-bold text-[14px] transition-opacity disabled:opacity-60"
                style={{ background: 'var(--color-accent-700)' }}
              >
                {pagandoParcela ? 'Registrando...' : '✓ Marcar como pago (hoje)'}
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
