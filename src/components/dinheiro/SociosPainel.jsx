/**
 * SociosPainel — "Quem deve a quem?" na tela Dinheiro: quem deve a quem (saldo
 * líquido entre cada par, com "Acertar"), histórico de acertos e, por lote, quanto cada sócio colocou (QuemPagouCard).
 * Editar a divisão de uma despesa continua no lote → Dinheiro.
 */
import React, { useEffect, useState } from 'react';
import { CalendarClock, Check, Loader2, Users } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import { loadTodosLotes } from '../../hooks/useSupabaseSync';
import { loadDespesasByLote } from '../../hooks/useDespesas';
import { loadMembrosPorLotes, loadPartesAVencer, loadPendencias, loadRateios } from '../../hooks/useRateio';
import { soSocios } from '../../lib/rateio';
import { logDbError } from '../../lib/logger';
import PendenciasCard from '../rateio/PendenciasCard';
import QuemPagouCard from '../rateio/QuemPagouCard';
import AcertosCard from '../rateio/AcertosCard';
import IconeCultura from '../IconeCultura';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDia = (iso) => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : ''; };

export default function SociosPainel({ onAbrirLote }) {
  const [blocos, setBlocos] = useState(null); // [{ lote, despesas, rateios, membros }]
  const [lotePorId, setLotePorId] = useState({});
  const [versao, setVersao] = useState(0);
  const [aVencer, setAVencer] = useState([]);
  const [quites, setQuites] = useState(false);

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const lotes = (await loadTodosLotes(500)) || [];
        const membrosPor = await loadMembrosPorLotes(lotes.map(l => l.id));
        const comSocios = lotes.filter(l => soSocios(membrosPor[l.id] || []).length > 1);
        const res = await Promise.all(comSocios.map(async (lote) => {
          const despesas = await loadDespesasByLote(lote.id);
          const rateios = await loadRateios(despesas.map(d => d.id));
          return { lote, despesas, rateios, membros: membrosPor[lote.id] || [] };
        }));
        if (cancel) return;
        setLotePorId(Object.fromEntries(lotes.map(l => [l.id, l])));
        setBlocos(res);
      } catch (e) {
        logDbError('SociosPainel.load', e);
        if (!cancel) setBlocos([]);
      }
    })();
    return () => { cancel = true; };
  }, [versao]);

  useEffect(() => {
    let cancel = false;
    loadPartesAVencer().then(a => { if (!cancel) setAVencer(a); });
    loadPendencias({ lancar: true })
      .then(p => { if (!cancel) setQuites(!p.length); })
      .catch(() => { if (!cancel) setQuites(false); }); // sem sinal: não afirma nada
    return () => { cancel = true; };
  }, [versao]);

  if (!blocos) {
    return <div className="flex justify-center py-16"><Loader2 size={24} className="animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="flex flex-col gap-1">
      {/* Quem deve a quem — some sozinho quando não há pendência */}
      {quites && blocos.length > 0 && (
        <p className="card flex items-center gap-2.5 px-4 py-3.5 mb-2.5 text-[14.5px] font-bold text-foreground">
          <Check size={19} aria-hidden="true" className="text-accent-700" /> Ninguém deve nada hoje
        </p>
      )}
      <PendenciasCard abertoInicial lotePorId={lotePorId} versao={versao} onMudou={() => setVersao(v => v + 1)} />
      {aVencer.length > 0 && (
        <div className="card flex items-start gap-3 px-3.5 py-3 mb-2.5">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-blue-50 text-blue-700">
            <CalendarClock size={19} aria-hidden="true" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[14.5px] font-bold text-foreground">Ainda vai vencer</p>
            {aVencer.map(p => (
              <p key={p.nome} className="text-[12.5px] text-muted-foreground leading-snug mt-0.5">
                {p.nome}: <strong className="text-foreground">{fmtBRL(p.total)}</strong> em parcelas · próxima {fmtDia(p.proxima)}
              </p>
            ))}
          </div>
        </div>
      )}
      {/* Acertos feitos (compensação), com "Desfazer" */}
      <AcertosCard versao={versao} onMudou={() => setVersao(v => v + 1)} />

      {blocos.length === 0 ? (
        <div className="card p-6 text-center">
          <Users size={28} className="mx-auto mb-2 text-muted-foreground opacity-50" />
          <p className="text-[14px] font-bold text-foreground">Nenhum lote com sócios</p>
          <p className="text-[12px] text-muted-foreground mt-1">
            Adicione sócios no lote (botão O lote) para dividir as despesas e ver aqui quem pagou o quê.
          </p>
        </div>
      ) : (
        blocos.map(({ lote, despesas, rateios, membros }) => {
          const c = CULTURAS[lote.cultura_id];
          const cor = c?.cor || 'var(--color-accent-700)';
          return (
            <div key={lote.id}>
              <button onClick={() => onAbrirLote?.(lote)}
                className="flex items-center gap-2 mb-2 px-1 text-left">
                <span className="text-[16px]"><IconeCultura id={c?.id} /></span>
                <span className="text-[13px] font-extrabold text-foreground">{lote.nome}</span>
                {onAbrirLote && <span className="text-[12px] font-bold" style={{ color: cor }}>abrir ›</span>}
              </button>
              <QuemPagouCard despesas={despesas} rateios={rateios} membros={membros} cor={cor} />
            </div>
          );
        })
      )}
    </div>
  );
}
