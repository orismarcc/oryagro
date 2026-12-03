import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Package2, Plus, Building2, Leaf, CheckCircle2, CalendarDays, AlertCircle, Clock, ArrowRight, UserPlus, Trash2, ChevronDown, Sprout, Ruler, X, TreeDeciduous, Zap } from 'lucide-react';
import { loadLotesByPropriedade, deleteLoteCompleto } from '../hooks/useSupabaseSync';
import { resumoAgendados, loadAtividadesPorLotes } from '../hooks/useAtividades';
import { useAnotar } from '../context/AnotarContext';
import { loadEstoque } from '../hooks/useGestao';
import { CULTURAS, CULTURAS_LIST } from '../data/culturas';
import { ehPerene } from '../lib/safra';
import { resolveLifecycle, fmtDiasRestantes, getFaseColor } from '../lib/lifecycle';
import { loadFarmMembers, addFarmMember, removeFarmMember, updateFarmMemberRole } from '../hooks/useFarmMembers';
import { supabase } from '../lib/supabase';
import { can, FARM_ACTIONS } from '../lib/permissions';
import PropriedadeLocalCard from './PropriedadeLocalCard';
import ComprasPropriedadeCard from './rateio/ComprasPropriedadeCard';
import { AcessoLotesForm, AcessoLotesLista } from './rateio/AcessoPorLote';



/** 'YYYY-MM-DD' → 'DD/MM' sem passar por UTC (evita perder um dia). */
function fmtDiaMes(iso) {
  if (!iso) return '—';
  const [, m, d] = String(iso).split('-');
  return d && m ? `${d}/${m}` : String(iso);
}

function LoteSummaryCard({ lote, onSelect, index, onDeleteLote, canDelete, atividades = [] }) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const cultura = CULTURAS[lote.cultura_id];
  if (!cultura) return null;
  const cor = cultura.cor;
  const lc  = resolveLifecycle(lote, cultura);
  const { diasDecorridos, progresso, prontoParaColheita, diasParaColheita, faseAtual, faseIndex } = lc;
  const faseColor = faseAtual ? getFaseColor(faseIndex) : null;

  const handleDelete = async (e) => {
    e.stopPropagation();
    setDeleting(true);
    await onDeleteLote(lote.id);
    setDeleting(false);
  };

  const isCampo = cultura.tipo === 'campo';
  const dimensao = isCampo
    ? `${lote.area_ha ?? '?'} ha`
    : lote.comprimento_m && lote.largura_m
      ? `${lote.comprimento_m}×${lote.largura_m} m`
      : '—';

  // Planting method label
  const metodoLabel = lote.metodo_propagacao && cultura.metodosPropagacao
    ? (cultura.metodosPropagacao.find(m => m.key === lote.metodo_propagacao)?.label ?? null)
    : null;

  // Badge de situação — baseado nos AGENDAMENTOS do produtor, não em previsão.
  const resumo = resumoAgendados(atividades);
  const scheduleStatus = (() => {
    if (diasDecorridos <= 0) return { label: 'Futuro', bg: 'var(--color-blue-100)', color: 'var(--color-blue-600)' };
    if (resumo.atrasadas > 0) {
      return { label: `${resumo.atrasadas} atrasada${resumo.atrasadas > 1 ? 's' : ''}`, bg: 'var(--color-red-100)', color: 'var(--color-red-600)' };
    }
    return { label: 'Em dia', bg: 'var(--color-accent-100)', color: 'var(--color-accent-600)' };
  })();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: (index ?? 0) * 0.05, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="card w-full p-4 relative"
      style={{ borderLeft: `3px solid ${cor}` }}
    >
      {/* Using div instead of button to avoid nested-button HTML violation (delete buttons are inside) */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(lote)}
        onKeyDown={(e) => e.key === 'Enter' && onSelect(lote)}
        className="w-full text-left cursor-pointer"
      >
      {/* Header row */}
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0" style={{ background: `color-mix(in srgb, ${cor} 8%, transparent)` }}>
          {cultura.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-[14px] font-bold text-foreground leading-tight truncate">{lote.nome}</p>
            {prontoParaColheita ? (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-1"
                style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-600)' }}>
                <CheckCircle2 size={9} /> Colheita
              </span>
            ) : faseAtual && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-1"
                style={{ background: faseColor.bg, color: faseColor.text }}>
                <Leaf size={9} /> {faseAtual}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-[11px] text-muted-foreground font-medium">{cultura.nome}</span>
            {ehPerene(lote) && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}>
                Safra {Number(lote.safra_numero) || 1}
              </span>
            )}
            <span className="text-[11px] text-muted-foreground">{dimensao}</span>
            {metodoLabel && (
              <span className="text-[11px] text-muted-foreground">{metodoLabel}</span>
            )}
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <CalendarDays size={9} style={{ color: cor }} />
              {new Date(lote.data_plantio + 'T12:00:00').toLocaleDateString('pt-BR')}
            </span>
          </div>
        </div>
        <div className="flex-shrink-0 text-right ml-1 flex flex-col items-end gap-1">
          <p className="text-[13px] font-black leading-none" style={{ color: cor }}>D{diasDecorridos}</p>
          <p className="text-[9px] text-muted-foreground">
            {prontoParaColheita ? 'pronto' : `${diasParaColheita}d`}
          </p>
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
            style={{ background: scheduleStatus.bg, color: scheduleStatus.color }}>
            {scheduleStatus.label}
          </span>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center gap-3 mb-2.5 flex-wrap">
        {lote.total_plantas > 0 && (
          <>
            <span className="text-[11px] text-muted-foreground">
              {(lote.total_plantas || 0).toLocaleString('pt-BR')} plantas
            </span>
            <span className="text-[10px] text-muted-foreground opacity-50">·</span>
          </>
        )}
        <span className="text-[11px] font-bold" style={{ color: prontoParaColheita ? 'var(--color-accent-600)' : cor }}>
          {progresso}% até 1ª colheita
        </span>
        {!prontoParaColheita && (
          <>
            <span className="text-[10px] text-muted-foreground opacity-50">·</span>
            <span className="text-[11px] text-muted-foreground">
              {fmtDiasRestantes(diasParaColheita)}
            </span>
          </>
        )}
      </div>

      {/* Progress bar */}
      <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--color-neutral-200)' }}>
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${progresso}%`, background: prontoParaColheita ? 'var(--color-accent-600)' : cor }} />
      </div>

      {/* Agendamentos do produtor (nada é previsto pelo sistema) */}
      {(() => {
        const { atrasadas, hoje, amanha, proxima } = resumo;
        if (!atrasadas && !hoje && !amanha && !proxima) return null;
        return (
          <div className="mt-2.5 pt-2.5 flex flex-wrap gap-1.5"
            style={{ borderTop: '1px solid var(--color-neutral-200)' }}>
            {atrasadas > 0 && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--color-red-100)', color: 'var(--color-red-600)' }}>
                <AlertCircle size={9} /> {atrasadas} atrasada{atrasadas > 1 ? 's' : ''}
              </span>
            )}
            {hoje && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--color-orange-50)', color: 'var(--color-orange-600)' }}>
                <Clock size={9} /> Hoje: {hoje.etapa}
              </span>
            )}
            {amanha && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--color-blue-100)', color: 'var(--color-blue-600)' }}>
                ↗ Amanhã: {amanha.etapa}
              </span>
            )}
            {!hoje && !amanha && proxima && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
                <ArrowRight size={9} /> {proxima.etapa} · {fmtDiaMes(proxima.data_prevista)}
              </span>
            )}
          </div>
        );
      })()}
      </div>

      {/* Delete control */}
      {canDelete && (
        <div className="mt-2.5 pt-2.5 flex justify-end" style={{ borderTop: '1px solid var(--color-neutral-200)' }}>
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-muted-foreground mr-1">Excluir lote?</span>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="text-[10px] font-bold px-2.5 py-1 rounded-lg"
                style={{ background: 'var(--color-red-100)', color: 'var(--color-red-600)' }}>
                {deleting ? '…' : 'Confirmar'}
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setConfirmDelete(false); }}
                className="text-[10px] font-medium px-2.5 py-1 rounded-lg"
                style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
                Cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={(e) => { e.stopPropagation(); setConfirmDelete(true); }}
              className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-red-500 transition-colors py-0.5 px-1">
              <Trash2 size={11} /> Excluir lote
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

function FarmMembersSection({ propriedade, userRole, lotes = [] }) {
  const [modo, setModo] = useState('lotes'); // 'lotes' = só alguns lotes · 'fazenda' = propriedade inteira
  const [versaoLotes, setVersaoLotes] = useState(0);
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('technician');
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState(null); // { type: 'success'|'error', text: string }
  const [confirmRemove, setConfirmRemove] = useState(null); // memberId to confirm

  // Load current user id (to identify owner vs others)
  const [currentUserId, setCurrentUserId] = useState(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setCurrentUserId(user?.id ?? null));
  }, []);

  useEffect(() => {
    if (!propriedade?.id) return;
    loadFarmMembers(propriedade.id).then(ms => {
      setMembers(ms);
      setLoadingMembers(false);
    });
  }, [propriedade?.id]);

  if (!can(userRole, FARM_ACTIONS.MANAGE_MEMBERS)) return null;

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setAdding(true);
    setMsg(null);
    const result = await addFarmMember(propriedade.id, email.trim(), role, currentUserId);
    if (result.success) {
      setMembers(prev => [...prev, result.member]);
      setEmail('');
      setMsg({ type: 'success', text: 'Usuário adicionado com sucesso.' });
    } else {
      setMsg({ type: 'error', text: result.error });
    }
    setAdding(false);
  };

  const handleRemove = async (memberId) => {
    setConfirmRemove(null);
    const ok = await removeFarmMember(memberId);
    if (ok) setMembers(prev => prev.filter(m => m.id !== memberId));
  };

  const handleRoleChange = async (memberId, newRole) => {
    const ok = await updateFarmMemberRole(memberId, newRole);
    if (ok) setMembers(prev => prev.map(m => m.id === memberId ? { ...m, role: newRole } : m));
  };

  const getInitials = (name, email) => {
    const n = name || email || '?';
    return n.slice(0, 2).toUpperCase();
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2 mb-3 px-1">
        <p className="section-label flex-1">Usuários e acessos</p>
      </div>

      {/* Add user form */}
      <div className="card p-4 mb-3">
        <div className="flex items-center gap-2 mb-3">
          <UserPlus size={14} className="text-accent-600" />
          <span className="text-[13px] font-bold text-foreground">Adicionar usuário</span>
        </div>
        {/* Acesso a quê: só alguns lotes, ou a propriedade inteira */}
        <div className="flex gap-1 p-1 rounded-xl mb-3" style={{ background: 'var(--color-neutral-200)' }}>
          {[['lotes', 'Só alguns lotes'], ['fazenda', 'Propriedade inteira']].map(([v, lbl]) => (
            <button key={v} type="button" onClick={() => { setModo(v); setMsg(null); }}
              className="flex-1 py-2 rounded-lg text-[12px] font-bold transition-all"
              style={modo === v ? { background: '#fff', color: 'var(--color-accent-700)', boxShadow: '0 1px 3px rgb(0 0 0 / 0.08)' } : { color: 'var(--color-neutral-500)' }}>
              {lbl}
            </button>
          ))}
        </div>
        {modo === 'lotes' ? (
          <AcessoLotesForm lotes={lotes} onAdded={() => setVersaoLotes(n => n + 1)} />
        ) : (
        <form onSubmit={handleAdd} className="flex flex-col gap-2">
          <p className="text-[11px] text-muted-foreground">
            Vê e mexe em <strong>todos</strong> os lotes, estoque e despesas da propriedade. A pessoa precisa já ter conta.
          </p>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="E-mail do usuário"
            required
            className="w-full px-3 py-2.5 rounded-xl text-[13px] outline-none"
            style={{ background: 'var(--color-neutral-100)', border: '1.5px solid var(--color-neutral-200)', color: 'var(--color-neutral-800)' }}
          />
          <div className="flex gap-2">
            <select
              value={role}
              onChange={e => setRole(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl text-[13px] outline-none"
              style={{ background: 'var(--color-neutral-100)', border: '1.5px solid var(--color-neutral-200)', color: 'var(--color-neutral-800)' }}
            >
              <option value="admin">Administrador</option>
              <option value="technician">Técnico</option>
            </select>
            <button
              type="submit"
              disabled={adding || !email.trim()}
              className="px-4 py-2.5 rounded-xl text-[13px] font-bold text-white disabled:opacity-50 transition-all active:scale-95"
              style={{ background: 'var(--color-accent-700)' }}
            >
              {adding ? '…' : 'Adicionar'}
            </button>
          </div>
          {msg && (
            <p className="text-[12px] font-medium px-1"
              style={{ color: msg.type === 'success' ? 'var(--color-accent-600)' : 'var(--color-red-600)' }}>
              {msg.text}
            </p>
          )}
        </form>
        )}
      </div>

      <p className="section-label mb-2 px-1">Propriedade inteira · {members.length}</p>

      {/* Members list */}
      {loadingMembers ? (
        <div className="h-12 rounded-2xl bg-muted animate-pulse" />
      ) : members.length === 0 ? (
        <div className="card p-4 text-center">
          <p className="text-[12px] text-muted-foreground">Nenhum membro adicionado ainda.</p>
        </div>
      ) : (
        <div className="card divide-y" style={{ borderColor: 'var(--color-neutral-200)' }}>
          {members.map(m => {
            const isOwner = m.user_id === propriedade.user_id;
            const isSelf = m.user_id === currentUserId;
            return (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                {/* Avatar */}
                <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[12px] font-bold text-white"
                  style={{ background: isOwner ? 'var(--color-accent-700)' : 'var(--color-neutral-400)' }}>
                  {getInitials(m.displayName, m.email)}
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-bold text-foreground truncate">
                    {m.displayName || m.email}
                    {isSelf && <span className="ml-1 text-[10px] font-normal text-muted-foreground">(você)</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">{m.email}</p>
                </div>
                {/* Role + actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {isOwner ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--color-blue-100)', color: 'var(--color-blue-700)' }}>
                      Proprietário
                    </span>
                  ) : (
                    <select
                      value={m.role}
                      onChange={e => handleRoleChange(m.id, e.target.value)}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full border-0 outline-none cursor-pointer"
                      style={{
                        background: m.role === 'admin' ? 'var(--color-blue-100)' : 'var(--color-accent-100)',
                        color:      m.role === 'admin' ? 'var(--color-blue-700)' : 'var(--color-accent-600)',
                      }}
                    >
                      <option value="admin">Administrador</option>
                      <option value="technician">Técnico</option>
                    </select>
                  )}
                  {!isOwner && (
                    confirmRemove === m.id ? (
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleRemove(m.id)}
                          className="text-[10px] font-bold px-2 py-1 rounded-lg"
                          style={{ background: 'var(--color-red-100)', color: 'var(--color-red-600)' }}>
                          Confirmar
                        </button>
                        <button onClick={() => setConfirmRemove(null)}
                          className="text-[10px] font-medium px-2 py-1 rounded-lg"
                          style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => setConfirmRemove(m.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg transition-colors hover:bg-red-50">
                        <Trash2 size={13} className="text-red-400" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AcessoLotesLista lotes={lotes} versao={versaoLotes} />
    </div>
  );
}

// ── Dialog: Novo Cultivo (seletor perene × anual) ───────────────────────────────
// Um único ponto de entrada: perene ou anual, tudo vira Lote (na perene as
// safras ficam dentro do mesmo lote).
function NovoCultivoDialog({ onPick, onClose }) {
  const perenes = CULTURAS_LIST.filter(c => c.tipoCultura === 'perene');
  const anuais  = CULTURAS_LIST.filter(c => c.tipoCultura === 'anual');

  const Lista = ({ Icon, titulo, sub, itens, onPick }) => (
    <div>
      <div className="flex items-center gap-1.5">
        <Icon size={14} style={{ color: BRAND }} />
        <p className="text-[12px] font-bold text-foreground">{titulo}</p>
      </div>
      <p className="text-[10.5px] text-muted-foreground mb-2">{sub}</p>
      <div className="grid grid-cols-2 gap-2">
        {itens.map(c => (
          <button key={c.id} onClick={() => onPick(c.id)}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-left transition-all active:scale-[0.98]"
            style={{ background: `color-mix(in srgb, ${c.cor} 7%, transparent)`, border: `1px solid color-mix(in srgb, ${c.cor} 19%, transparent)` }}>
            <span className="text-lg leading-none">{c.emoji}</span>
            <span className="text-[12.5px] font-semibold text-foreground leading-tight">{c.nome}</span>
          </button>
        ))}
      </div>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end justify-center sm:items-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        className="relative bg-background rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="px-5 pt-5 pb-3 border-b border-border flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="text-[15px] font-bold text-foreground">Novo cultivo</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">Escolha a cultura — o resto o app organiza sozinho.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-5">
          <Lista Icon={TreeDeciduous} titulo="Cultura perene"
            sub="Dura anos: as safras ficam dentro do mesmo lote." itens={perenes} onPick={onPick} />
          <Lista Icon={Sprout} titulo="Cultura anual"
            sub="Ciclo único (planta, colhe, encerra)." itens={anuais} onPick={onPick} />
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}

const BRAND = 'var(--color-accent-700)';
const GOLD  = 'var(--color-orange-500)';

/** Métrica compacta do resumo da propriedade. */
function StatBox({ icon: Icon, label, value, accent = false }) {
  return (
    <div className="card p-3">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Icon size={13} style={{ color: accent ? GOLD : BRAND }} />
        <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground truncate">{label}</span>
      </div>
      <p className="text-[19px] font-black leading-none tabular-nums" style={{ color: accent ? GOLD : 'var(--color-text-primary)' }}>
        {value}
      </p>
    </div>
  );
}

/** Tile de ação — primário (preenchido) para CTAs, secundário (card) para utilitários. */
function ActionTile({ icon: Icon, label, sub, onClick, primary = false, badge = 0 }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex flex-col items-start gap-2.5 p-3 rounded-2xl text-left transition-transform active:scale-[0.97]"
      style={primary
        ? { background: BRAND, color: '#fff', boxShadow: `0 8px 18px -8px ${BRAND}` }
        : { background: 'var(--color-background-primary-default)', color: 'var(--color-text-primary)', border: '1px solid var(--color-neutral-200)' }}
    >
      <span className="flex items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
        style={primary ? { background: 'rgba(255,255,255,0.22)' } : { background: `color-mix(in srgb, ${BRAND} 8%, transparent)`, color: BRAND }}>
        <Icon size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-[12.5px] font-bold leading-tight">{label}</p>
        {sub && (
          <p className="text-[10px] leading-tight mt-0.5"
            style={{ color: primary ? 'rgba(255,255,255,0.78)' : 'var(--color-neutral-500)' }}>
            {sub}
          </p>
        )}
      </div>
      {badge > 0 && (
        <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center"
          style={{ background: 'var(--color-red-600)', color: '#fff' }}>
          {badge}
        </span>
      )}
    </button>
  );
}

export default function PropriedadePage({ propriedade, userRole, onBack, onSelectLote, onGoEstoque, onAddLote }) {
  const [lotes, setLotes]         = useState([]);
  const [alertas, setAlertas]     = useState(0);
  const [loading, setLoading]     = useState(true);
  const [showNovoCultivo, setShowNovoCultivo] = useState(false);
  const [showAcoes, setShowAcoes] = useState(false); // ações escondidas por padrão
  // localização salva nesta sessão (reflete na tela sem recarregar a propriedade)
  const [localProp, setLocalProp] = useState({});

  useEffect(() => {
    Promise.all([
      loadLotesByPropriedade(propriedade.id),
      loadEstoque(propriedade.id),
    ]).then(([ls, insumos]) => {
      // Lote único: perenes e anuais na mesma lista (perenes primeiro).
      setLotes([...ls.filter(ehPerene), ...ls.filter(l => !ehPerene(l))]);
      setAlertas(insumos.filter(i => i.quantidade <= i.quantidade_minima && i.quantidade_minima > 0).length);
      setLoading(false);
    });
  }, [propriedade.id]);


  const handleDeleteLote = async (id) => {
    const ok = await deleteLoteCompleto(id);
    if (ok) setLotes(prev => prev.filter(l => l.id !== id));
  };

  // Lançamentos do cronograma (Supabase) — base dos badges de agendamento
  const { versao } = useAnotar();
  const loteKey = lotes.map(l => l.id).join(',');
  const [atividadesPorLote, setAtividadesPorLote] = useState({});
  useEffect(() => {
    let cancel = false;
    loadAtividadesPorLotes(loteKey ? loteKey.split(',') : []).then(rows => {
      if (cancel || !rows) return;
      const g = {};
      rows.forEach(r => { (g[r.plantio_id] = g[r.plantio_id] || []).push(r); });
      setAtividadesPorLote(g);
    });
    return () => { cancel = true; };
  }, [loteKey, versao]);

  const canDeleteLote = can(userRole, FARM_ACTIONS.DELETE_ANY);

  // ── Resumo da propriedade ──
  const resumo = useMemo(() => {
    const areaLotes   = lotes.reduce((s, l) => s + (parseFloat(l.area_ha) || 0), 0);
    const prontos = lotes.filter(l => {
      const c = CULTURAS[l.cultura_id];
      try { return c && resolveLifecycle(l, c).prontoParaColheita; } catch { return false; }
    }).length;
    const culturas = new Set(lotes.map(x => x.cultura_id).filter(Boolean));
    return {
      areaTotal: Math.round(areaLotes * 100) / 100,
      prontos,
      nCulturas: culturas.size,
      nPlantios: lotes.length,
    };
  }, [lotes]);

  const localTxt = [propriedade.cidade, propriedade.estado].filter(Boolean).join(' · ');

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-5 pb-6" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <button onClick={onBack} className="flex items-center gap-1.5 text-white/60 text-[12px] font-medium mb-4 hover:text-white transition-colors">
          <ArrowLeft size={14} /> Propriedades
        </button>
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl flex items-center justify-center border flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.26)' }}>
            <Building2 size={22} color="white" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-white text-xl font-extrabold leading-tight truncate">{propriedade.nome}</h1>
            <p className="text-white/60 text-[12px] mt-0.5 flex items-center gap-1.5 flex-wrap">
              {localTxt && <span className="flex items-center gap-1"><Building2 size={11} /> {localTxt}</span>}
              {localTxt && <span className="opacity-40">·</span>}
              <span>{resumo.nPlantios} lote{resumo.nPlantios !== 1 ? 's' : ''}</span>
              <span className="opacity-40">·</span>
              <span>{resumo.areaTotal.toLocaleString('pt-BR')} ha</span>
            </p>
            {/* Localização (coordenadas + lápis) — base do clima/irrigação */}
            <div className="mt-1">
              <PropriedadeLocalCard
                propriedade={{ ...propriedade, ...localProp }}
                onSaved={(loc) => setLocalProp(loc)}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="page-body pt-4 pb-32 flex flex-col gap-5">

        {/* ── Resumo ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatBox icon={Leaf} label="Lotes" value={lotes.length} />
          <StatBox icon={Sprout} label="Culturas" value={resumo.nCulturas} />
          <StatBox icon={Ruler} label="Área total" value={`${resumo.areaTotal.toLocaleString('pt-BR')} ha`} />
          <StatBox icon={CheckCircle2} label="P/ colheita" value={resumo.prontos} accent={resumo.prontos > 0} />
        </div>

        {/* ── Ações (colapsáveis, com destaque quando recolhido) ── */}
        <div>
          {!showAcoes ? (
            <button onClick={() => setShowAcoes(true)}
              className="card w-full flex items-center gap-3 p-3.5 transition-all active:scale-[0.99]">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `color-mix(in srgb, ${BRAND} 10%, transparent)` }}>
                <Zap size={17} style={{ color: BRAND }} />
              </div>
              <div className="flex-1 text-left min-w-0">
                <p className="text-[13px] font-bold text-foreground leading-tight flex items-center gap-1.5">
                  Ações rápidas
                  {alertas > 0 && (
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full text-white" style={{ background: 'var(--color-red-600)' }}>
                      {alertas}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">Novo cultivo · estoque</p>
              </div>
              <motion.div animate={{ y: [0, 3, 0] }} transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}>
                <ChevronDown size={20} style={{ color: BRAND }} />
              </motion.div>
            </button>
          ) : (
            <>
              <button onClick={() => setShowAcoes(false)} className="w-full flex items-center justify-between mb-0.5">
                <p className="section-label">Ações rápidas</p>
                <span className="flex items-center gap-1 text-[11px] font-bold" style={{ color: BRAND }}>
                  Ocultar <ChevronDown size={15} className="rotate-180" />
                </span>
              </button>
              <motion.div
                initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                transition={{ duration: 0.22 }} style={{ overflow: 'hidden' }}>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                  <ActionTile icon={Plus}      label="Novo cultivo" sub="Perene ou anual" onClick={() => setShowNovoCultivo(true)} primary />
                  <ActionTile icon={Package2}  label="Estoque"     sub="Insumos"         onClick={onGoEstoque}              badge={alertas} />
                </div>
              </motion.div>
            </>
          )}
        </div>


        {/* ── Lotes (perenes e anuais) ───────────────────────────────────── */}
        <div>
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <p className="section-label">Lotes</p>
              <span className="text-[11px] text-muted-foreground flex-shrink-0">{lotes.length}</span>
            </div>
            <button
              onClick={() => setShowNovoCultivo(true)}
              className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl flex-shrink-0"
              style={{ background: `color-mix(in srgb, ${BRAND} 8%, transparent)`, color: BRAND }}
            >
              <Plus size={12} /> Novo
            </button>
          </div>

          {loading ? (
            <div className="space-y-2">{[1,2].map(i => <div key={i} className="h-20 rounded-2xl bg-muted animate-pulse" />)}</div>
          ) : lotes.length === 0 ? (
            <button
              onClick={() => setShowNovoCultivo(true)}
              className="w-full card p-6 flex flex-col items-center gap-2.5 text-center transition-transform active:scale-[0.98]"
              style={{ borderStyle: 'dashed', borderColor: `color-mix(in srgb, ${BRAND} 33%, transparent)` }}
            >
              <span className="flex items-center justify-center w-11 h-11 rounded-2xl" style={{ background: `color-mix(in srgb, ${BRAND} 8%, transparent)`, color: BRAND }}>
                <Leaf size={20} />
              </span>
              <p className="text-[13px] font-bold text-foreground">Adicionar primeiro lote</p>
              <p className="text-[11px] text-muted-foreground max-w-[17rem] leading-snug">
                Perene (acerola, maracujá…) ou anual (alface, quiabo…): cada plantio é um lote. Na perene, as safras ficam dentro do lote.
              </p>
              <span className="mt-1 text-[11px] font-bold px-3 py-1.5 rounded-xl" style={{ background: BRAND, color: '#fff' }}>
                + Novo Lote
              </span>
            </button>
          ) : (
            <div className="space-y-3">
              {lotes.map((lote, i) => (
                <LoteSummaryCard
                  key={lote.id}
                  lote={lote}
                  onSelect={onSelectLote}
                  index={i}
                  onDeleteLote={handleDeleteLote}
                  canDelete={canDeleteLote}
                  atividades={atividadesPorLote[lote.id]}
                />
              ))}
            </div>
          )}
        </div>

        {/* Gastos lançados na propriedade e distribuídos entre os lotes */}
        <ComprasPropriedadeCard propriedade={propriedade} lotes={lotes} podeLancar={canDeleteLote} />

        <FarmMembersSection propriedade={propriedade} userRole={userRole} lotes={lotes} />
      </div>

      <AnimatePresence>
        {showNovoCultivo && (
          <NovoCultivoDialog
            onClose={() => setShowNovoCultivo(false)}
            onPick={(culturaId) => {
              setShowNovoCultivo(false);
              onAddLote(culturaId);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
