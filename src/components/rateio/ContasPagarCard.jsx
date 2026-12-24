/**
 * ContasPagarCard — aviso no Início com as parcelas de compras a prazo
 * (cartão/boleto) vencidas ou que vencem nos próximos 7 dias, para QUEM PAGOU
 * a compra (o pagador; sem pagador, quem lançou). "Paguei" marca a parcela;
 * a compra com vários itens aparece como uma parcela só. Some quando não há.
 * `todas` (Dinheiro → Quanto gastei?): todas as que faltam, sem limite de data.
 * Não confundir com as pendências entre sócios (PendenciasCard).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Check, Loader2, Undo2 } from 'lucide-react';
import { supabase, getUserId } from '../../lib/supabase';
import { loadContasPagar, pagarParcelas } from '../../hooks/useParcelamento';
import { hojeLocalISO } from '../../hooks/useAtividades';
import { useToast } from '../../context/ToastContext';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDia = (iso) => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : '—'; };

/** Junta as parcelas do mesmo número da mesma nota (compra com vários itens). */
function agrupar(parcelas) {
  const m = new Map();
  for (const p of parcelas) {
    const d = p.despesa || {};
    const chave = `${d.nota_id || p.despesa_id}:${p.numero_parcela}`;
    const g = m.get(chave) || { chave, ids: [], valor: 0, numero: p.numero_parcela, vencimento: p.data_vencimento, despesa: d, nItens: 0 };
    g.ids.push(p.id);
    g.valor = Math.round((g.valor + Number(p.valor || 0)) * 100) / 100;
    g.nItens += 1;
    m.set(chave, g);
  }
  return [...m.values()].sort((a, b) => (a.vencimento > b.vencimento ? 1 : -1));
}

export default function ContasPagarCard({ lotePorId = {}, versao, todas = false }) {
  const toast = useToast();
  const [contas, setContas] = useState([]);
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(null);
  const [pagas, setPagas] = useState([]); // pagas agora (para Desfazer)

  const carregar = useCallback(async () => {
    const hoje = hojeLocalISO();
    const ate = new Date(Date.parse(`${hoje}T12:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10); // hoje + 7 dias
    const [rows, uid] = await Promise.all([loadContasPagar({ ate: todas ? null : ate }), getUserId()]);
    if (!rows.length || !uid) return [];
    // só de quem pagou a compra: o membro pagador ligado à minha conta (ou, sem pagador, quem lançou)
    const ids = [...new Set(rows.map(r => r.despesa?.id).filter(Boolean))];
    const { data: ds } = await supabase.from('despesas').select('id, user_id, pagador_membro_id').in('id', ids);
    const pagIds = [...new Set((ds || []).map(d => d.pagador_membro_id).filter(Boolean))];
    const { data: ms } = pagIds.length ? await supabase.from('lote_membros').select('id, user_id').in('id', pagIds) : { data: [] };
    const userDoMembro = Object.fromEntries((ms || []).map(m => [m.id, m.user_id]));
    const minhas = new Set((ds || []).filter(d => (d.pagador_membro_id ? userDoMembro[d.pagador_membro_id] === uid : d.user_id === uid)).map(d => d.id));
    return rows.filter(r => minhas.has(r.despesa?.id));
  }, [todas]);

  useEffect(() => {
    let cancel = false;
    carregar().then(rs => { if (!cancel) setContas(rs); }).catch(() => { /* offline: sem o aviso */ });
    return () => { cancel = true; };
  }, [carregar, versao]);

  if (!contas.length && !pagas.length) return null;

  const hoje = hojeLocalISO();
  const grupos = agrupar(contas);
  const total = grupos.reduce((s, g) => s + g.valor, 0);
  const vencidas = grupos.filter(g => g.vencimento < hoje).length;

  const pagar = async (g) => {
    setOcupado(g.chave);
    const ok = await pagarParcelas(g.ids, true);
    setOcupado(null);
    if (!ok) { toast.error('Não foi possível marcar como paga.'); return; }
    setPagas(ps => [{ ...g }, ...ps]);
    setContas(await carregar());
  };
  const desfazer = async (g) => {
    setOcupado(g.chave);
    const ok = await pagarParcelas(g.ids, false);
    setOcupado(null);
    if (!ok) { toast.error('Não foi possível desfazer.'); return; }
    setPagas(ps => ps.filter(x => x.chave !== g.chave));
    setContas(await carregar());
  };
  const nome = (g) => (g.nItens > 1 ? `Compra com ${g.nItens} itens` : (g.despesa.produto || g.despesa.subcategoria || g.despesa.categoria || 'Compra'));

  return (
    <div className="card overflow-hidden mb-2.5">
      <LinhaInicio Icon={CreditCard} tom="blue" destaque aberto={aberto} onClick={() => setAberto(a => !a)}
        titulo={grupos.length ? `${fmtBRL(total)} ${todas ? 'em parcelas a pagar' : 'em contas a pagar'}` : 'Parcela paga'}
        sub={grupos.length
          ? `${grupos.length} ${grupos.length === 1 ? 'parcela' : 'parcelas'}${vencidas ? ` · ${vencidas} vencida${vencidas === 1 ? '' : 's'}` : ''} · ${todas ? `próxima ${fmtDia(grupos[0].vencimento)}` : 'próximos 7 dias'}`
          : 'Toque para ver ou desfazer'} />

      <Recolher aberto={aberto}>
        <div className="px-3 py-3 flex flex-col gap-1.5" style={{ background: 'var(--color-blue-50)' }}>
          {pagas.map(g => (
            <div key={`p-${g.chave}`} className="flex items-center gap-2 rounded-xl px-3 py-2"
              style={{ background: 'var(--color-accent-50)', border: '1px solid var(--color-accent-200)' }}>
              <Check size={14} style={{ color: 'var(--color-accent-700)' }} />
              <p className="flex-1 min-w-0 text-[12px] font-bold" style={{ color: 'var(--color-accent-800)' }}>
                Paga: {nome(g)} · parcela {g.numero} · {fmtBRL(g.valor)}
              </p>
              <button onClick={() => desfazer(g)} disabled={ocupado === g.chave}
                className="min-h-11 flex items-center gap-1 px-2 rounded-xl text-[12px] font-bold" style={{ color: 'var(--color-accent-800)' }}>
                {ocupado === g.chave ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />} Desfazer
              </button>
            </div>
          ))}
          {grupos.map(g => {
            const lote = lotePorId[g.despesa.plantio_id];
            const atrasada = g.vencimento < hoje;
            return (
              <div key={g.chave} className="flex items-center gap-2 bg-white rounded-xl px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-bold leading-snug">{nome(g)} · {fmtBRL(g.valor)}</p>
                  <p className="text-[12px] leading-snug" style={{ color: atrasada ? 'var(--color-red-700)' : 'var(--color-neutral-500)' }}>
                    Parcela {g.numero} · {atrasada ? 'venceu' : 'vence'} {fmtDia(g.vencimento)}{g.vencimento.slice(0, 4) !== hoje.slice(0, 4) ? `/${g.vencimento.slice(0, 4)}` : ''}{lote ? ` · ${lote.nome || 'lote'}` : ''}
                  </p>
                </div>
                <button onClick={() => pagar(g)} disabled={ocupado === g.chave}
                  className="min-h-11 flex items-center gap-1 px-3 rounded-xl text-[12px] font-bold text-white"
                  style={{ background: 'var(--color-blue-600)' }}>
                  {ocupado === g.chave ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Paguei
                </button>
              </div>
            );
          })}
        </div>
      </Recolher>
    </div>
  );
}
