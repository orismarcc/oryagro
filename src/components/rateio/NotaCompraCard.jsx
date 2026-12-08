/**
 * NotaCompraCard — uma compra com vários itens (mesma nota fiscal) mostrada
 * como UMA compra: total, cada item (com editar/excluir), quanto cada sócio
 * paga na nota inteira (Quitar quita todas as partes dele) e o comprovante.
 */
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Clock, Loader2, Pencil, Trash2, Receipt, ChevronDown } from 'lucide-react';
import { rateioDaNota } from '../../lib/notaCompra';
import { quitarRateio } from '../../hooks/useRateio';
import { useToast } from '../../context/ToastContext';
import DespesaExtras from './DespesaExtras';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const fmtData = (iso) => { const [y, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}/${y}` : '—'; };

export default function NotaCompraCard({
  grupo, rateios = {}, anexos = {}, membros = [], cor, canDelete, editId, onEditar, onExcluir, onMudou,
}) {
  const toast = useToast();
  const [aberto, setAberto] = useState(true);
  const [confirmar, setConfirmar] = useState(null);
  const [quitando, setQuitando] = useState(null);
  const { itens, total } = grupo;
  const primeiro = itens[0];
  const partes = rateioDaNota(itens, rateios);
  const falta = partes.reduce((s, p) => s + p.pendente, 0);
  const pagador = membros.find(m => m.id === primeiro.pagador_membro_id)?.nome;
  // Comprovantes de qualquer item valem para a nota toda; novos vão no 1º item.
  const todosAnexos = itens.flatMap(it => anexos[it.id] || []);

  const quitar = async (p) => {
    setQuitando(p.membroId);
    let ok = true;
    for (const id of p.idsPendentes) ok = (await quitarRateio(id, true)) && ok;
    setQuitando(null);
    if (!ok) { toast.error('Não foi possível quitar tudo. Tente de novo.'); }
    else toast.success(`Quitado: ${p.nome} ✓`);
    onMudou?.();
  };

  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card p-4">
      <button type="button" onClick={() => setAberto(a => !a)} className="w-full text-left" aria-expanded={aberto}>
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full"
            style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}>
            {fmtData(primeiro.data)}
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
            style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-600)' }}>
            <Receipt size={10} /> Compra · {itens.length} itens
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-bold text-foreground truncate">
            {itens.map(it => it.produto || it.subcategoria || it.categoria).join(', ')}
          </p>
          <span className="flex items-center gap-1 flex-shrink-0">
            <span className="text-[15px] font-extrabold tabular-nums" style={{ color: cor }}>{fmtBRL(total)}</span>
            <ChevronDown size={15} className="text-muted-foreground" style={{ transform: aberto ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
          </span>
        </div>
        {pagador && <p className="text-[11px] font-semibold mt-0.5">💳 Pagou: {pagador}</p>}
        {primeiro.observacao && <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{primeiro.observacao}</p>}
      </button>

      <AnimatePresence initial={false}>
        {aberto && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }} style={{ overflow: 'hidden' }}>
            {/* Itens */}
            <div className="mt-2.5 rounded-xl divide-y" style={{ border: '1px solid var(--color-neutral-200)' }}>
              {itens.map(it => (
                <div key={it.id} className="flex items-center gap-2 pl-3 pr-1 py-1.5"
                  style={{ borderColor: 'var(--color-neutral-200)', background: editId === it.id ? `color-mix(in srgb, ${cor} 6%, transparent)` : undefined }}>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12.5px] font-bold text-foreground truncate">{it.produto || it.subcategoria || it.categoria}</p>
                    <p className="text-[10.5px] text-muted-foreground truncate">
                      {[it.subcategoria || it.categoria, it.quantidade != null ? `${fmtQ(it.quantidade)} ${it.unidade || ''}` : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="text-[12.5px] font-bold tabular-nums" style={{ color: cor }}>{fmtBRL(it.valor)}</span>
                  {canDelete && (confirmar === it.id ? (
                    <span className="flex items-center gap-1">
                      <button onClick={() => { setConfirmar(null); onExcluir(it.id); }}
                        className="text-[11px] font-bold px-2 py-1 rounded-lg bg-red-100 text-red-600">Excluir</button>
                      <button onClick={() => setConfirmar(null)}
                        className="text-[11px] font-bold px-2 py-1 rounded-lg bg-neutral-100 text-neutral-500">Não</button>
                    </span>
                  ) : (
                    <span className="flex items-center">
                      <button onClick={() => onEditar(it)} aria-label="Editar item"
                        className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground"><Pencil size={13} /></button>
                      <button onClick={() => setConfirmar(it.id)} aria-label="Excluir item"
                        className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground"><Trash2 size={13} /></button>
                    </span>
                  ))}
                </div>
              ))}
            </div>

            {/* Quanto cada sócio paga na compra inteira */}
            {partes.length > 0 && (
              <div className="flex flex-col gap-1 mt-2.5">
                {partes.map(p => {
                  const pago = p.pendente <= 0;
                  return (
                    <div key={p.membroId} className="flex items-center gap-2 text-[12px]">
                      <span className="flex-1 min-w-0 truncate">{p.nome}</span>
                      <span className="font-bold tabular-nums">{fmtBRL(p.valor)}</span>
                      <button onClick={() => !pago && quitar(p)} disabled={pago || quitando === p.membroId}
                        className="min-w-[84px] flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold"
                        style={pago
                          ? { background: 'var(--color-accent-100)', color: 'var(--color-accent-700)' }
                          : { background: 'var(--color-orange-500)', color: '#fff' }}>
                        {quitando === p.membroId ? <Loader2 size={11} className="animate-spin" /> : pago ? <Check size={11} /> : <Clock size={11} />}
                        {pago ? 'Pago' : `Quitar ${fmtBRL(p.pendente)}`}
                      </button>
                    </div>
                  );
                })}
                {falta > 0 && (
                  <p className="text-[10.5px] font-semibold mt-0.5" style={{ color: 'var(--color-orange-700)' }}>
                    ⚠ Falta quitar {fmtBRL(falta)}
                  </p>
                )}
              </div>
            )}

            {/* Comprovante da nota (anexa no 1º item; vale para todos) */}
            <DespesaExtras despesa={primeiro} anexos={todosAnexos} cor={cor} onMudou={onMudou} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
