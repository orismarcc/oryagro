import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Package2, Plus, TrendingUp, TrendingDown, X, Trash2, AlertTriangle, Pencil, ChevronLeft, Wallet, Boxes } from 'lucide-react';
import { loadEstoque, upsertInsumo, deleteInsumo, addMovimento, loadMovimentos, loadMovimentosBatch } from '../hooks/useGestao';
import { loadLotesByPropriedade } from '../hooks/useSupabaseSync';
import { useFarm } from '../context/FarmContext';
import { can, FARM_ACTIONS } from '../lib/permissions';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import ListaComprasCard from './ListaComprasCard';

// ── Constante de segurança para padding acima da navbar ──────────────────────
// Todos os bottom-sheets devem usar isso no último elemento scrollável.
const SAFE_BOTTOM = 'calc(env(safe-area-inset-bottom, 0px) + 84px)';

const INSUMOS_PADRAO = [
  { nome: 'Calcário dolomítico', unidade: 'kg' },
  { nome: 'Esterco bovino',      unidade: 'kg' },
  { nome: 'NPK 10-10-10',        unidade: 'kg' },
  { nome: 'Ureia 46%',           unidade: 'kg' },
  { nome: 'Nitrato de Cálcio',   unidade: 'kg' },
  { nome: 'Defensivo foliar',    unidade: 'L' },
  { nome: 'Sementes (geral)',    unidade: 'un' },
];

const UNIDADES = ['kg', 'L', 'g', 'mL', 'saco', 'un'];

function statusColor(qty, min) {
  if (qty <= 0)       return 'var(--color-red-600)';
  if (qty <= min)     return 'var(--color-orange-500)';
  return 'var(--color-accent-600)';
}

function StatusDot({ qty, min }) {
  const c = statusColor(qty, min);
  return <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: c }} />;
}

// ── Helper: wrapper de bottom-sheet ─────────────────────────────────────────
function BottomSheet({ onClose, children, maxHeight = '92vh' }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col justify-end"
      style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="rounded-t-3xl overflow-y-auto"
        style={{ background: 'white', maxHeight, overscrollBehavior: 'contain' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full" style={{ background: 'var(--color-neutral-200)' }} />
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

// ── Modal: movimentação ──────────────────────────────────────────────────────

function MovModal({ insumo, propriedadeId, onClose, onMoved, canEdit = false }) {
  // Técnicos só podem registrar saídas (uso); entradas são exclusivas de admin/dono
  const [tipo, setTipo]     = useState(canEdit ? 'entrada' : 'saida');
  const [qty, setQty]       = useState('');
  const [valorPago, setValorPago] = useState(''); // total pago (só entrada)
  const [obs, setObs]       = useState('');
  const [data, setData]     = useState(() => new Date().toISOString().split('T')[0]);
  const [saving, setSaving] = useState(false);

  // Preço unitário AUTOMÁTICO da entrada = valor pago ÷ quantidade
  const qtyNum = parseFloat(qty) || 0;
  const valorPagoNum = parseFloat(valorPago) || 0;
  const precoUnitEntrada = (tipo === 'entrada' && qtyNum > 0 && valorPagoNum > 0)
    ? valorPagoNum / qtyNum
    : null;
  const [historico, setHistorico] = useState([]);
  const [lotes, setLotes] = useState([]);
  const [loteSelecionado, setLoteSelecionado] = useState('');

  useEffect(() => {
    // Guarda de corrida: histórico de outro insumo não pode chegar depois e
    // sobrescrever o do insumo aberto agora.
    let cancelado = false;
    loadMovimentos(insumo.id).then(r => { if (!cancelado) setHistorico(r); });
    return () => { cancelado = true; };
  }, [insumo.id]);

  useEffect(() => {
    if (!propriedadeId) return;
    loadLotesByPropriedade(propriedadeId).then(ls => {
      setLotes(ls.filter(l => l.status === 'ativo'));
    }).catch(() => {});
  }, [propriedadeId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!qty || parseFloat(qty) <= 0) return;
    if (tipo === 'saida' && parseFloat(qty) > insumo.quantidade) {
      const ok = window.confirm(
        `A quantidade de saída (${parseFloat(qty)} ${insumo.unidade}) é maior que o estoque disponível (${insumo.quantidade} ${insumo.unidade}). O estoque ficará negativo. Deseja continuar?`
      );
      if (!ok) return;
    }
    setSaving(true);
    await addMovimento({
      insumoId: insumo.id,
      tipo,
      quantidade: parseFloat(qty),
      observacao: obs.trim() || null,
      data,
      plantioId: tipo === 'saida' && loteSelecionado ? loteSelecionado : null,
      precoUnitarioMovimento: precoUnitEntrada,   // recalcula o preço médio do insumo
    });
    setSaving(false);
    onMoved();
    onClose();
  };

  return (
    <BottomSheet onClose={onClose}>
      <div className="px-5 pt-2 pb-3 flex items-center justify-between border-b" style={{ borderColor: 'var(--color-neutral-200)' }}>
        <div>
          <h3 className="font-bold text-[15px]">{insumo.nome}</h3>
          <p className="text-[11px] text-muted-foreground">
            Estoque atual: <strong>{insumo.quantidade} {insumo.unidade}</strong>
          </p>
        </div>
        <button onClick={onClose} className="w-11 h-11 rounded-full flex items-center justify-center bg-muted">
          <X size={14} />
        </button>
      </div>

      <div className="px-5 py-4 space-y-4" style={{ paddingBottom: SAFE_BOTTOM }}>
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Tipo — entrada apenas para admin/dono */}
          <div className={canEdit ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'}>
            {[
              canEdit ? { k: 'entrada', l: 'Entrada (compra)', Icon: TrendingUp  } : null,
              { k: 'saida',   l: 'Saída (uso)',      Icon: TrendingDown },
            ].filter(Boolean).map(({ k, l, Icon }) => (
              <button key={k} type="button" onClick={() => setTipo(k)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-[12px] font-bold transition-all"
                style={tipo === k
                  ? { background: k === 'entrada' ? 'var(--color-accent-100)' : 'var(--color-red-100)', color: k === 'entrada' ? 'var(--color-accent-600)' : 'var(--color-red-600)', border: `1.5px solid ${k === 'entrada' ? 'var(--color-accent-300)' : 'var(--color-red-300)'}` }
                  : { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-500)' }}>
                <Icon size={13} /> {l}
              </button>
            ))}
          </div>

          {tipo === 'saida' && lotes.length > 0 && (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Lote (opcional)
              </label>
              <select
                value={loteSelecionado}
                onChange={e => setLoteSelecionado(e.target.value)}
                className="w-full mt-1 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
                style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }}
              >
                <option value="">— nenhum lote específico —</option>
                {lotes.map(l => (
                  <option key={l.id} value={l.id}>
                    {l.nome || `Lote #${l.id}`}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-muted-foreground mt-1">
                Vincule a saída a um lote para rastrear o consumo no custo de produção.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Quantidade ({insumo.unidade})
              </label>
              <input type="number" min="0.01" step="0.01" value={qty} onChange={e => setQty(e.target.value)} required
                className="w-full mt-1 rounded-xl border px-3 py-2 text-[13px] font-bold outline-none"
                style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Data</label>
              <input type="date" value={data} onChange={e => setData(e.target.value)}
                className="w-full mt-1 rounded-xl border px-3 py-2 text-[13px] outline-none"
                style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
            </div>
          </div>

          {/* Valor pago — só na entrada; calcula o preço unitário automaticamente */}
          {tipo === 'entrada' && (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Valor total pago (R$) — opcional
              </label>
              <input type="number" min="0" step="0.01" value={valorPago} onChange={e => setValorPago(e.target.value)}
                placeholder="0,00"
                className="w-full mt-1 rounded-xl border px-3 py-2 text-[13px] outline-none"
                style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
              <div className="flex items-center justify-between mt-2 rounded-xl px-3 py-2"
                style={{ background: 'color-mix(in srgb, var(--color-accent-700) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--color-accent-700) 20%, transparent)' }}>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--color-accent-700)' }}>Preço unitário (automático)</span>
                <span className="text-[13px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
                  {precoUnitEntrada !== null
                    ? `R$ ${precoUnitEntrada.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / ${insumo.unidade}`
                    : '—'}
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Observação (opcional)
            </label>
            <input type="text" value={obs} onChange={e => setObs(e.target.value)}
              placeholder="Ex: Compra na agropecuária"
              className="w-full mt-1 rounded-xl border px-3 py-2 text-[13px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
          </div>

          <button type="submit" disabled={saving || !qty}
            className="w-full py-3 rounded-xl text-[13px] font-bold text-white disabled:opacity-50"
            style={{ background: tipo === 'entrada' ? 'var(--color-accent-600)' : 'var(--color-red-600)' }}>
            {saving ? 'Salvando…' : tipo === 'entrada' ? 'Registrar Entrada' : 'Registrar Saída'}
          </button>
        </form>

        {historico.length > 0 && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
              Últimos movimentos
            </p>
            <div className="space-y-1.5">
              {historico.map(m => {
                const [ano, mes, dia] = m.data.split('-');
                return (
                  <div key={m.id} className="flex items-center gap-2 px-3 py-2 rounded-xl"
                    style={{ background: m.tipo === 'entrada' ? 'var(--color-accent-50)' : 'var(--color-red-50)' }}>
                    {m.tipo === 'entrada'
                      ? <TrendingUp size={11} style={{ color: 'var(--color-accent-600)' }} />
                      : <TrendingDown size={11} style={{ color: 'var(--color-red-600)' }} />}
                    <span className="text-[12px] font-bold flex-1"
                      style={{ color: m.tipo === 'entrada' ? 'var(--color-accent-600)' : 'var(--color-red-600)' }}>
                      {m.tipo === 'entrada' ? '+' : '-'}{m.quantidade} {insumo.unidade}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{dia}/{mes}/{ano}</span>
                    {(() => {
                      const loteLabel = m.plantio?.nome ? `Lote: ${m.plantio.nome}` : '';
                      return (m.observacao || loteLabel) && (
                        <span className="text-[10px] text-muted-foreground truncate max-w-[100px]">
                          {m.observacao || loteLabel}
                        </span>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

// ── Modal: adicionar / editar insumo ─────────────────────────────────────────
// Quando `existingInsumo` é passado, opera em modo edição.

function InsumoFormModal({ onClose, onSaved, propriedadeId, existingInsumo = null }) {
  const isEdit = !!existingInsumo;

  const [nome,    setNome]    = useState(existingInsumo?.nome    ?? '');
  const [unidade, setUnidade] = useState(existingInsumo?.unidade ?? 'kg');
  // Estoque mínimo: % do nível da última compra (padrão 25%) ou valor fixo
  const [minTipo, setMinTipo] = useState(existingInsumo?.minimo_tipo ?? 'percent');
  const [minPct,  setMinPct]  = useState(String(existingInsumo?.minimo_percentual ?? 25));
  const [minVal,  setMinVal]  = useState(existingInsumo?.quantidade_minima != null ? String(existingInsumo.quantidade_minima) : '');
  // Edição: preço unitário direto (correção). Cadastro: derivado do valor pago.
  const [preco,   setPreco]   = useState(existingInsumo?.preco_unitario != null    ? String(existingInsumo.preco_unitario)    : '');
  // Quantidade inicial — só disponível no cadastro (não no edit, pois a
  // quantidade real é controlada pelas movimentações)
  const [qtdInicial, setQtdInicial] = useState('');
  // Valor total pago pela quantidade inicial — usado para calcular o preço unitário
  const [valorPago, setValorPago] = useState('');
  const [saving, setSaving] = useState(false);

  // Preço unitário AUTOMÁTICO no cadastro = valor pago ÷ quantidade inicial
  const qtdInicialNum = parseFloat(qtdInicial) || 0;
  const valorPagoNum  = parseFloat(valorPago)  || 0;
  const precoCalculado = (qtdInicialNum > 0 && valorPagoNum > 0) ? valorPagoNum / qtdInicialNum : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    // Edit → preço digitado; Cadastro → preço calculado do valor pago
    const precoUnit = isEdit ? (parseFloat(preco) || 0) : precoCalculado;
    const pct = Math.min(100, Math.max(0, parseFloat(minPct) || 0));

    // O saldo NÃO é gravado aqui: nasce em 0 e a quantidade inicial entra
    // como movimentação (antes ela era somada duas vezes).
    const row = await upsertInsumo({
      id: existingInsumo?.id,
      nome,
      unidade,
      preco_unitario: precoUnit,
      propriedadeId,
      minimoTipo: minTipo,
      minimoPercentual: pct,
      quantidadeMinima: parseFloat(minVal) || 0,
    });
    const qtd = isEdit ? 0 : qtdInicialNum;

    setSaving(false);

    if (!row) return; // erro já logado em upsertInsumo

    // Se estamos cadastrando com quantidade inicial > 0, registra uma
    // movimentação de "entrada" para manter o histórico consistente.
    if (!isEdit && qtd > 0) {
      await addMovimento({
        insumoId: row.id,
        tipo: 'entrada',
        quantidade: qtd,
        observacao: 'Estoque inicial',
        data: new Date().toISOString().split('T')[0],
        plantioId: null,
        precoUnitarioMovimento: precoUnit,   // alimenta o preço médio ponderado
      });
    }

    onSaved(row);
    onClose();
  };

  return (
    <BottomSheet onClose={onClose}>
      <div className="px-5 pt-2 pb-3 border-b flex items-center justify-between"
        style={{ borderColor: 'var(--color-neutral-200)' }}>
        <h3 className="font-bold text-[15px]">
          {isEdit ? `Editar — ${existingInsumo.nome}` : 'Novo insumo'}
        </h3>
        <button onClick={onClose} className="w-11 h-11 rounded-full flex items-center justify-center bg-muted">
          <X size={14} />
        </button>
      </div>

      {/* Sugestões rápidas — só no cadastro */}
      {!isEdit && (
        <div className="px-5 pt-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
            Sugestões rápidas
          </p>
          <div className="flex flex-wrap gap-1.5 mb-1">
            {INSUMOS_PADRAO.map(s => (
              <button key={s.nome} type="button"
                onClick={() => { setNome(s.nome); setUnidade(s.unidade); }}
                className="text-[11px] px-2.5 py-1 rounded-full font-semibold"
                style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-600)' }}>
                {s.nome}
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="px-5 pt-3 space-y-3"
        style={{ paddingBottom: SAFE_BOTTOM }}>

        {/* Nome */}
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Nome do insumo
          </label>
          <input type="text" value={nome} onChange={e => setNome(e.target.value)} required
            placeholder="Ex: Ureia 46%"
            className="w-full mt-1 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
            style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
        </div>

        {/* Unidade */}
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Unidade
          </label>
          <select value={unidade} onChange={e => setUnidade(e.target.value)}
            className="w-full mt-1 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
            style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }}>
            {UNIDADES.map(u => <option key={u}>{u}</option>)}
          </select>
        </div>

        {/* Estoque mínimo — % (padrão) ou valor fixo */}
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Estoque mínimo (avisa quando chegar nele)
          </label>
          <div className="flex gap-2 mt-1">
            <div className="flex p-0.5 rounded-xl flex-shrink-0" style={{ background: 'var(--color-neutral-200)' }}>
              {[['percent', '%'], ['valor', unidade]].map(([v, lbl]) => (
                <button key={v} type="button" onClick={() => setMinTipo(v)}
                  className="px-3 py-2 rounded-lg text-[12px] font-bold"
                  style={minTipo === v ? { background: '#fff', color: 'var(--color-accent-700)' } : { color: 'var(--color-neutral-500)' }}>
                  {lbl}
                </button>
              ))}
            </div>
            <input type="number" min="0" step="any"
              max={minTipo === 'percent' ? 100 : undefined}
              value={minTipo === 'percent' ? minPct : minVal}
              onChange={e => (minTipo === 'percent' ? setMinPct(e.target.value) : setMinVal(e.target.value))}
              className="flex-1 min-w-0 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
          </div>
          <p className="text-[10px] text-muted-foreground mt-1 leading-snug">
            {minTipo === 'percent'
              ? `${minPct || 0}% do estoque após a última compra${isEdit && existingInsumo.quantidade_referencia
                  ? ` = ${(existingInsumo.quantidade_referencia * (parseFloat(minPct) || 0) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unidade}`
                  : ''}. Atualiza sozinho a cada compra.`
              : `Avisa quando o saldo chegar a ${minVal || 0} ${unidade}.`}
          </p>
        </div>

        {/* Quantidade inicial — APENAS no cadastro */}
        {!isEdit && (
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Quantidade inicial ({unidade})
              <span className="ml-1 normal-case font-normal opacity-60">— opcional</span>
            </label>
            <input type="number" min="0" step="0.01" value={qtdInicial}
              onChange={e => setQtdInicial(e.target.value)} placeholder="0"
              className="w-full mt-1 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
            <p className="text-[10px] text-muted-foreground mt-1 leading-snug">
              Se você já tem este insumo, informe a quantidade atual. Será registrada como entrada inicial.
            </p>
          </div>
        )}

        {/* Preço — no cadastro é calculado do valor pago; no edit é direto */}
        {isEdit ? (
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Preço unitário (R$) — opcional
            </label>
            <input type="number" min="0" step="0.01" value={preco}
              onChange={e => setPreco(e.target.value)} placeholder="0,00"
              className="w-full mt-1 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
          </div>
        ) : (
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Valor total pago (R$) — opcional
            </label>
            <input type="number" min="0" step="0.01" value={valorPago}
              onChange={e => setValorPago(e.target.value)} placeholder="0,00"
              className="w-full mt-1 rounded-xl border px-3 py-2.5 text-[13px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
            <div className="flex items-center justify-between mt-2 rounded-xl px-3 py-2"
              style={{ background: 'color-mix(in srgb, var(--color-accent-700) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--color-accent-700) 20%, transparent)' }}>
              <span className="text-[11px] font-semibold" style={{ color: 'var(--color-accent-700)' }}>Preço unitário (automático)</span>
              <span className="text-[13px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
                {precoCalculado > 0
                  ? `R$ ${precoCalculado.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / ${unidade}`
                  : '—'}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1 leading-snug">
              Calculado do valor pago ÷ quantidade inicial. Informe a quantidade acima para calcular.
            </p>
          </div>
        )}

        <button type="submit" disabled={saving || !nome}
          className="w-full py-3 rounded-xl text-[13px] font-bold text-white disabled:opacity-50"
          style={{ background: 'var(--color-accent-700)' }}>
          {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Adicionar insumo'}
        </button>
      </form>
    </BottomSheet>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────

/**
 * Calcula dias restantes de uso baseado nos últimos 30 dias de movimentos tipo 'saida'.
 * Retorna null se não houver histórico suficiente.
 */
function calcDiasRestantes(insumo, movimentos) {
  const hoje = new Date();
  const limite = new Date(hoje.getTime() - 30 * 86_400_000);
  const saidasRecentes = movimentos.filter(m => {
    if (m.tipo !== 'saida') return false;
    if (!m.data) return false;
    return new Date(m.data + 'T12:00:00') >= limite;
  });
  if (saidasRecentes.length === 0) return null;
  const totalSaida = saidasRecentes.reduce((s, m) => s + (m.quantidade ?? 0), 0);
  if (totalSaida <= 0) return null;
  const taxaDiaria = totalSaida / 30;
  return Math.floor(insumo.quantidade / taxaDiaria);
}

export default function EstoquePage({ propriedadeId = null, onBack }) {
  const { getUserRole } = useFarm();
  const userRole = getUserRole(propriedadeId);
  const canDelete = can(userRole, FARM_ACTIONS.DELETE_ANY);
  // I-09: technician can view but not add/edit/delete stock
  const canEdit   = can(userRole, FARM_ACTIONS.EDIT_ESTOQUE);

  const [insumos,    setInsumos]    = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [movModal,   setMovModal]   = useState(null);   // insumo object | null
  const [addModal,   setAddModal]   = useState(false);
  const [editModal,  setEditModal]  = useState(null);   // insumo object | null
  const [diasPorInsumo, setDiasPorInsumo] = useState({}); // { [insumoId]: dias | null }

  const reload = useCallback(
    () => loadEstoque(propriedadeId).then(setInsumos),
    [propriedadeId]
  );

  useEffect(() => {
    reload().then(() => setLoading(false));
  }, [reload]);

  // Realtime: reflect changes from other farm members / devices instantly
  useRealtimeSync('estoque_insumos',   reload, { column: 'propriedade_id', value: propriedadeId });
  useRealtimeSync('estoque_movimentos', reload);

  // Load movimentos for all insumos to compute dias restantes (1 batch query)
  useEffect(() => {
    if (insumos.length === 0) return;
    let cancelled = false;
    const ids = insumos.map(i => i.id);
    loadMovimentosBatch(ids).then(movMap => {
      if (cancelled) return;
      const diasMap = {};
      insumos.forEach(i => {
        const movs = movMap[i.id] || [];
        diasMap[i.id] = calcDiasRestantes(i, movs);
      });
      setDiasPorInsumo(diasMap);
    });
    return () => { cancelled = true; };
  }, [insumos]);

  const alertas = insumos.filter(i => i.quantidade <= i.quantidade_minima && i.quantidade_minima > 0);

  // Valor imobilizado em estoque (Σ quantidade × preço unitário, quando informado)
  const valorEstoque = insumos.reduce(
    (s, i) => s + (parseFloat(i.quantidade) || 0) * (parseFloat(i.preco_unitario) || 0), 0,
  );
  const fmtBRL = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);

  const handleDelete = async (id) => {
    if (!window.confirm('Remover este insumo?')) return;
    await deleteInsumo(id);
    setInsumos(prev => prev.filter(i => i.id !== id));
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="gradient-hero px-5 pb-5" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        {onBack && (
          <button onClick={onBack}
            className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors mb-3"
          >
            <ChevronLeft size={16} />
            <span className="text-[12px] font-semibold">Voltar</span>
          </button>
        )}
        <p className="text-white/55 text-xs font-semibold uppercase tracking-widest mb-1">Estoque</p>
        <h1 className="font-display text-white text-2xl font-extrabold leading-tight">Insumos</h1>
        <p className="text-white/50 text-[11px] mt-1">
          {insumos.length} insumo{insumos.length !== 1 ? 's' : ''} cadastrado{insumos.length !== 1 ? 's' : ''}
        </p>
      </div>

      <div className="page-body pt-4 pb-32 space-y-4">
        {/* ── Resumo do estoque ── */}
        {!loading && insumos.length > 0 && (
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { icon: Boxes, label: 'Itens', value: insumos.length, cor: 'var(--color-accent-700)' },
              { icon: AlertTriangle, label: 'Alertas', value: alertas.length, cor: alertas.length > 0 ? 'var(--color-red-600)' : 'var(--color-accent-700)', destaca: alertas.length > 0 },
              { icon: Wallet, label: 'Valor', value: valorEstoque > 0 ? fmtBRL(valorEstoque) : '—', cor: 'var(--color-orange-500)', destaca: valorEstoque > 0 },
            ].map(({ icon: Icon, label, value, cor, destaca }) => (
              <div key={label} className="card p-3">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Icon size={13} style={{ color: cor }} />
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground truncate">{label}</span>
                </div>
                <p className="text-[17px] font-black leading-none tabular-nums" style={{ color: destaca ? cor : 'var(--color-text-primary)' }}>{value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Action bar */}
        <div className="flex items-center justify-between">
          <p className="section-label">Insumos cadastrados</p>
          {/* I-09: only admin/owner can add insumos */}
          {canEdit && (
            <button
              onClick={() => setAddModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-bold text-white"
              style={{ background: 'var(--color-accent-700)', boxShadow: '0 8px 18px -8px var(--color-accent-700)' }}
            >
              <Plus size={13} /> Adicionar insumo
            </button>
          )}
        </div>
        {/* Alertas */}
        {alertas.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="rounded-2xl p-4"
            style={{ background: 'var(--color-amber-50)', border: '1px solid var(--color-amber-200)' }}>
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={14} style={{ color: 'var(--color-orange-500)' }} />
              <p className="text-[12px] font-bold" style={{ color: 'var(--color-orange-500)' }}>
                {alertas.length} insumo{alertas.length !== 1 ? 's' : ''} abaixo do mínimo
              </p>
            </div>
            {alertas.map(i => (
              <p key={i.id} className="text-[11px] text-muted-foreground">
                · {i.nome}: {i.quantidade} {i.unidade} (mín. {i.quantidade_minima})
              </p>
            ))}
          </motion.div>
        )}

        {/* ── Lista de compras inteligente (do cronograma dos lotes ativos) ── */}
        {!loading && (
          <ListaComprasCard propriedadeId={propriedadeId} insumos={insumos} />
        )}

        {/* Lista */}
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => <div key={i} className="h-16 rounded-xl bg-muted animate-pulse" />)}
          </div>
        ) : insumos.length === 0 ? (
          canEdit ? (
            <button
              onClick={() => setAddModal(true)}
              className="w-full card p-6 flex flex-col items-center gap-2.5 text-center transition-transform active:scale-[0.98]"
              style={{ borderStyle: 'dashed', borderColor: 'color-mix(in srgb, var(--color-accent-700) 40%, transparent)' }}
            >
              <span className="flex items-center justify-center w-11 h-11 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--color-accent-700) 10%, transparent)', color: 'var(--color-accent-700)' }}>
                <Package2 size={20} />
              </span>
              <p className="text-[13px] font-bold text-foreground">Cadastrar primeiro insumo</p>
              <p className="text-[11px] text-muted-foreground max-w-[17rem] leading-snug">
                Registre calcário, adubos e defensivos — o app baixa o estoque automaticamente conforme o cronograma é executado.
              </p>
              <span className="mt-1 text-[11px] font-bold px-3 py-1.5 rounded-xl" style={{ background: 'var(--color-accent-700)', color: '#fff' }}>
                + Adicionar insumo
              </span>
            </button>
          ) : (
            <div className="text-center py-16">
              <Package2 size={36} className="mx-auto mb-3 opacity-30" />
              <p className="text-[13px] text-muted-foreground">Nenhum insumo cadastrado.</p>
            </div>
          )
        ) : (
          <div className="space-y-2">
            {insumos.map(insumo => {
              const cor = statusColor(insumo.quantidade, insumo.quantidade_minima);
              const pct = insumo.quantidade_minima > 0
                ? Math.min(100, (insumo.quantidade / (insumo.quantidade_minima * 2)) * 100)
                : 50;
              const dias = diasPorInsumo[insumo.id] ?? null;
              const diasCor = dias !== null && dias < 7 ? 'var(--color-red-600)' : dias !== null && dias < 30 ? 'var(--color-orange-500)' : 'var(--color-neutral-500)';
              return (
                <motion.div key={insumo.id}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  className="card p-4">
                  <div className="flex items-center gap-3">
                    <StatusDot qty={insumo.quantidade} min={insumo.quantidade_minima} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-bold text-foreground leading-none">{insumo.nome}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {insumo.quantidade} {insumo.unidade}
                        {insumo.quantidade_minima > 0 && ` · mín. ${insumo.quantidade_minima} ${insumo.unidade}`}
                      </p>
                      {dias !== null && (
                        <p className="text-[10px] font-bold mt-0.5" style={{ color: diasCor }}>
                          ~{dias} dia{dias !== 1 ? 's' : ''} restante{dias !== 1 ? 's' : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {/* Editar — I-09: apenas admin/dono */}
                      {canEdit && (
                        <button
                          onClick={() => setEditModal(insumo)}
                          className="w-11 h-11 flex items-center justify-center rounded-lg transition-colors"
                          style={{ color: 'var(--color-neutral-500)' }}
                          title="Editar"
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      {/* Movimentar — todos podem registrar uso */}
                      <button
                        onClick={() => setMovModal(insumo)}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold"
                        style={{ background: `color-mix(in srgb, ${cor} 8%, transparent)`, color: cor }}>
                        Movimentar
                      </button>
                      {/* Deletar — I-09: apenas admin/dono */}
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(insumo.id)}
                          className="w-11 h-11 flex items-center justify-center rounded-lg text-muted-foreground hover:text-red-500 transition-colors">
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  {/* Progress bar */}
                  <div className="mt-2.5 h-1 rounded-full overflow-hidden" style={{ background: 'var(--color-neutral-200)' }}>
                    <div className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, background: cor }} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {movModal && (
          <MovModal
            insumo={movModal}
            propriedadeId={propriedadeId}
            onClose={() => setMovModal(null)}
            onMoved={reload}
            canEdit={canEdit}
          />
        )}
        {addModal && (
          <InsumoFormModal
            onClose={() => setAddModal(false)}
            onSaved={row => setInsumos(prev => [...prev, row])}
            propriedadeId={propriedadeId}
          />
        )}
        {editModal && (
          <InsumoFormModal
            existingInsumo={editModal}
            onClose={() => setEditModal(null)}
            onSaved={row => setInsumos(prev => prev.map(i => i.id === row.id ? row : i))}
            propriedadeId={propriedadeId}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
