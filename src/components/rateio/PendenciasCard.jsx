/**
 * PendenciasCard — aviso DESTACADO no Início (e em Dinheiro → Quem deve a quem?) com o que ainda
 * não foi pago entre os sócios. Mostra o SALDO LÍQUIDO entre cada par de
 * pessoas (o que um deve ao outro já descontado o que o outro deve a ele —
 * `lib/compensacao.js`) e "Acertar" quita tudo entre os dois de uma vez, com
 * "Desfazer". Partes sem credor ou com vários credores seguem uma a uma.
 * Some sozinho quando não há pendência.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Check, HandCoins, Loader2, ArrowRightLeft, Undo2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { loadPendencias, quitarRateio, acertarPendencias, desfazerAcerto } from '../../hooks/useRateio';
import { agruparPendencias } from '../../lib/notaCompra';
import { compensarPendencias, totalLiquidoPorPessoa } from '../../lib/compensacao';
import { useFarm } from '../../context/FarmContext';
import { useToast } from '../../context/ToastContext';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDiaMes = (iso) => { const [, m, d] = String(iso || '').split('-'); return d && m ? `${d}/${m}` : '—'; };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Uma pendência (ou a parte da pessoa numa compra com vários itens), com "Quitar". */
function LinhaParte({ r, lotePorId, quitando, onQuitar, mostrarCredor = true }) {
  const { isGlobalAdmin: podeAcertar } = useFarm();
  const d = r.despesa || {};
  const lote = lotePorId[d.plantio_id];
  return (
    <div className="flex items-center gap-2 bg-white rounded-xl px-3 py-2">
      <div className="flex-1 min-w-0">
        <p className="text-[12.5px] font-bold truncate">
          {mostrarCredor
            ? `${r.membro?.nome} deve ${fmtBRL(r.valor)}${r.credores?.length ? ` a ${r.credores.map(c => c.nome).join(' e ')}` : ''}`
            : fmtBRL(r.valor)}
        </p>
        <p className="text-[12px] text-muted-foreground truncate">
          {fmtDiaMes(d.data)} · {r.nItens > 1 ? `compra com ${r.nItens} itens` : (d.produto || d.descricao || d.subcategoria || d.categoria)}
          {lote ? ` · ${lote.nome || 'lote'}` : ''}
        </p>
      </div>
      {podeAcertar && <button onClick={() => onQuitar(r)} disabled={quitando === r.id}
        className="min-h-11 flex items-center gap-1 px-2.5 rounded-xl text-[12px] font-bold"
        style={{ color: 'var(--color-accent-700)', border: '1px solid var(--color-accent-300)' }}>
        {quitando === r.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Quitar
      </button>}
    </div>
  );
}

export default function PendenciasCard({ lotePorId = {}, versao, onMudou, abertoInicial = false }) {
  const toast = useToast();
  const { isGlobalAdmin: podeAcertar } = useFarm(); // só o administrador da propriedade; o banco confere de novo
  const [itens, setItens] = useState([]);
  const [aberto, setAberto] = useState(abertoInicial);
  const [quitando, setQuitando] = useState(null);
  const [confirmar, setConfirmar] = useState(null);     // chave do par aguardando o 2º toque
  const [detalhe, setDetalhe] = useState(() => new Set());
  const [recentes, setRecentes] = useState([]);         // acertos feitos agora: [{ id, texto }]

  const carregar = useCallback(async () => {
    try { setItens(await loadPendencias()); } catch { /* offline: sem o aviso */ }
  }, []);
  useEffect(() => {
    let cancel = false;
    loadPendencias().then(rs => { if (!cancel) setItens(rs); }).catch(() => { /* offline: sem o aviso */ });
    return () => { cancel = true; };
  }, [versao]);

  if (!itens.length && !recentes.length) return null;

  const comp = compensarPendencias(itens);
  const porPessoa = totalLiquidoPorPessoa(comp);
  const total = porPessoa.reduce((s, p) => s + Math.round(p.total * 100), 0) / 100;
  const outras = agruparPendencias(comp.outras);

  const depois = () => { carregar(); onMudou?.(); };

  const quitar = async (r) => {
    setQuitando(r.id);
    let ok = true;
    for (const id of r.ids || [r.id]) ok = (await quitarRateio(id, true)) && ok;
    setQuitando(null);
    if (!ok) { toast.error('Não foi possível quitar.'); return; }
    toast.success(`Quitado: ${r.membro?.nome || ''} ✓`);
    depois();
  };

  const acertar = async (p) => {
    if (confirmar !== p.chave) { setConfirmar(p.chave); return; }
    setConfirmar(null);
    setQuitando(p.chave);
    const r = await acertarPendencias({
      ids: p.ids, devedorNome: p.devedor.nome, credorNome: p.credor.nome, valor: p.valor, descontado: p.descontado,
    });
    setQuitando(null);
    if (!r.ok) {
      toast.error(r.mudou ? 'As pendências mudaram enquanto isso. Confira de novo.' : 'Não foi possível acertar. Verifique a conexão.');
      carregar();
      return;
    }
    const texto = p.valor > 0
      ? `${p.devedor.nome} pagou ${fmtBRL(p.valor)} a ${p.credor.nome}`
      : `${p.devedor.nome} e ${p.credor.nome} acertaram (uma dívida anulou a outra)`;
    setRecentes(rs => [{ id: r.id, texto }, ...rs]);
    toast.success('Acerto feito ✓');
    depois();
  };

  const desfazer = async (a) => {
    setQuitando(a.id);
    const ok = await desfazerAcerto(a.id);
    setQuitando(null);
    if (!ok) { toast.error('Não foi possível desfazer.'); return; }
    setRecentes(rs => rs.filter(x => x.id !== a.id));
    toast.success('Acerto desfeito — as pendências voltaram.');
    depois();
  };

  const alternarDetalhe = (chave) => setDetalhe(s => {
    const n = new Set(s);
    if (n.has(chave)) n.delete(chave); else n.add(chave);
    return n;
  });

  return (
    <div className="card overflow-hidden mb-2.5">
      <LinhaInicio Icon={HandCoins} tom="orange" destaque aberto={aberto} onClick={() => setAberto(a => !a)}
        titulo={total > 0 ? `${fmtBRL(total)} para acertar` : itens.length ? 'Pendências que se anulam' : 'Acerto feito'}
        sub={porPessoa.length
          ? porPessoa.map(p => `${p.nome} ${fmtBRL(p.total)}`).join(' · ')
          : itens.length ? (podeAcertar ? 'Toque para acertar' : 'Toque para ver') : 'Toque para ver ou desfazer'} />

      <Recolher aberto={aberto}>
        <div className="px-3 py-3 flex flex-col gap-1.5" style={{ background: 'var(--color-orange-50)' }}>
          {recentes.map(a => (
            <div key={a.id} className="flex items-center gap-2 rounded-xl px-3 py-2"
              style={{ background: 'var(--color-accent-50)', border: '1px solid var(--color-accent-200)' }}>
              <Check size={14} style={{ color: 'var(--color-accent-700)' }} />
              <p className="flex-1 min-w-0 text-[12px] font-bold" style={{ color: 'var(--color-accent-800)' }}>{a.texto}</p>
              {podeAcertar && <button onClick={() => desfazer(a)} disabled={quitando === a.id}
                className="min-h-11 flex items-center gap-1 px-2 rounded-xl text-[12px] font-bold"
                style={{ color: 'var(--color-accent-800)' }}>
                {quitando === a.id ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />} Desfazer
              </button>}
            </div>
          ))}

          {comp.pares.map(p => {
            const vendo = detalhe.has(p.chave);
            const esperando = confirmar === p.chave;
            const linhasDev = agruparPendencias(p.partesDevedor);
            const linhasCred = agruparPendencias(p.partesCredor);
            return (
              <div key={p.chave} className="bg-white rounded-xl overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-2">
                  <button onClick={() => alternarDetalhe(p.chave)} className="flex-1 min-w-0 min-h-11 text-left">
                    <p className="text-[12.5px] font-bold leading-snug">
                      {p.valor > 0
                        ? `${p.devedor.nome} deve ${fmtBRL(p.valor)} a ${p.credor.nome}`
                        : `${p.devedor.nome} e ${p.credor.nome} estão quites`}
                    </p>
                    <p className="text-[12px] text-muted-foreground leading-snug mt-0.5">
                      {p.descontado > 0 && <ArrowRightLeft size={11} className="inline -mt-0.5 mr-1" style={{ color: 'var(--color-accent-600)' }} />}
                      {p.descontado > 0
                        ? `${fmtBRL(p.bruto)} − ${fmtBRL(p.descontado)} que ${p.credor.nome} deve a ${p.devedor.nome}`
                        : plural(linhasDev.length, 'pendência', 'pendências')}
                      {' · '}{vendo ? 'ocultar' : 'ver'}
                    </p>
                  </button>
                  {podeAcertar && <button onClick={() => acertar(p)} disabled={quitando === p.chave}
                    className="min-h-11 flex items-center gap-1 px-3 rounded-xl text-[12px] font-bold text-white"
                    style={{ background: esperando ? 'var(--color-accent-800)' : 'var(--color-accent-600)' }}>
                    {quitando === p.chave ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                    {esperando ? 'Confirmar' : 'Acertar'}
                  </button>}
                </div>
                {esperando && (
                  <p className="px-3 pb-2 text-[12px]" style={{ color: 'var(--color-accent-800)' }}>
                    {p.valor > 0
                      ? `Toque de novo quando ${p.devedor.nome} pagar ${fmtBRL(p.valor)} a ${p.credor.nome}: tudo entre os dois fica quitado.`
                      : 'Toque de novo: as dívidas entre os dois se anulam e tudo fica quitado.'}
                  </p>
                )}
                <AnimatePresence initial={false}>
                  {vendo && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                      <div className="px-2 pb-2 flex flex-col gap-1" style={{ background: 'var(--color-neutral-50)' }}>
                        <p className="px-1 pt-2 text-[12px] font-bold text-muted-foreground">{p.devedor.nome} deve a {p.credor.nome}</p>
                        {linhasDev.map(r => <LinhaParte key={r.id} r={r} lotePorId={lotePorId} quitando={quitando} onQuitar={quitar} mostrarCredor={false} />)}
                        {linhasCred.length > 0 && (
                          <>
                            <p className="px-1 pt-1 text-[12px] font-bold text-muted-foreground">Descontado: {p.credor.nome} deve a {p.devedor.nome}</p>
                            {linhasCred.map(r => <LinhaParte key={r.id} r={r} lotePorId={lotePorId} quitando={quitando} onQuitar={quitar} mostrarCredor={false} />)}
                          </>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

          {outras.map(r => <LinhaParte key={r.id} r={r} lotePorId={lotePorId} quitando={quitando} onQuitar={quitar} />)}
          {!podeAcertar && <p className="px-1 pt-1 text-[12.5px] text-muted-foreground">Quem marca como pago é o administrador da propriedade.</p>}
        </div>
      </Recolher>
    </div>
  );
}
