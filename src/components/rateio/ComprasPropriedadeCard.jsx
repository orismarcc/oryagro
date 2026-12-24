/**
 * ComprasPropriedadeCard — gastos lançados na PROPRIEDADE e para quais lotes
 * foram. Botão para lançar uma nova compra (CompraPropriedadeSheet).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Plus, ShoppingCart } from 'lucide-react';
import { loadComprasPropriedade, loadComprovantes } from '../../hooks/useRateio';
import { CULTURAS } from '../../data/culturas';
import Pressable from '../movimento/Pressable';
import CompraPropriedadeSheet from './CompraPropriedadeSheet';
import DespesaExtras from './DespesaExtras';
import IconeCultura from '../IconeCultura';

const BRAND = 'var(--color-accent-700)';
const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const fmtData = (iso) => { const [y, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}/${y}` : '—'; };

export default function ComprasPropriedadeCard({ propriedade, lotes = [], podeLancar = true }) {
  const [compras, setCompras] = useState([]);
  const [anexos, setAnexos] = useState({});
  const [aberto, setAberto] = useState(false);
  const [todas, setTodas] = useState(false);

  const carregar = useCallback(async () => {
    const cs = await loadComprasPropriedade(propriedade.id);
    setCompras(cs);
    setAnexos(await loadComprovantes(cs.map(c => c.id)));
  }, [propriedade.id]);
  useEffect(() => {
    let cancel = false;
    (async () => {
      const cs = await loadComprasPropriedade(propriedade.id);
      const an = await loadComprovantes(cs.map(c => c.id));
      if (!cancel) { setCompras(cs); setAnexos(an); }
    })();
    return () => { cancel = true; };
  }, [propriedade.id]);

  const lotePorId = Object.fromEntries(lotes.map(l => [l.id, l]));
  const nomeLote = (id) => {
    const l = lotePorId[id];
    const c = CULTURAS[l?.cultura_id];
    return l?.nome || c?.nome || 'Lote';
  };
  const visiveis = todas ? compras : compras.slice(0, 4);

  return (
    <div>
      {podeLancar && (
        <Pressable tecla tamanho="grande" onClick={() => setAberto(true)} style={{ background: BRAND }}
          className="w-full mb-4 rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2">
          <Plus size={18} aria-hidden="true" /> Lançar compra
        </Pressable>
      )}
      {compras.length === 0 ? (
        <div className="card p-4 flex items-center gap-3">
          <ShoppingCart size={20} className="flex-shrink-0" style={{ color: BRAND }} aria-hidden="true" />
          <p className="text-[13.5px] text-muted-foreground">
            {podeLancar ? 'Comprou algo para o sítio todo, como calcário, adubo ou serviço? Lance uma vez só e divida entre os lotes.' : 'Nenhuma compra dividida ainda.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {visiveis.map(c => (
            <div key={c.id} className="card p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[14px] font-bold leading-snug">{c.produto || c.descricao || c.subcategoria || c.categoria}</p>
                <p className="text-[14px] font-extrabold flex-shrink-0" style={{ color: BRAND }}>{fmtBRL(c.valor)}</p>
              </div>
              <p className="text-[12px] text-muted-foreground">
                {fmtData(c.data)}{c.quantidade != null ? ` · ${fmtQ(c.quantidade)} ${c.unidade || ''}` : ''}
              </p>
              {c.produto && c.descricao && (
                <p className="text-[12px] mt-1" style={{ color: 'var(--color-blue-800)' }}>{c.descricao}</p>
              )}
              {c.destinos.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {c.destinos.map(d => (
                    <span key={d.id} className="text-[12px] font-semibold px-2 py-1 rounded-lg"
                      style={{ background: 'var(--color-accent-50)', color: BRAND }}>
                      <IconeCultura id={lotePorId[d.plantio_id]?.cultura_id} /> {nomeLote(d.plantio_id)}: {d.quantidade != null ? `${fmtQ(d.quantidade)} ${d.unidade || ''} · ` : ''}{fmtBRL(d.valor)}
                    </span>
                  ))}
                </div>
              )}
              <DespesaExtras despesa={c} anexos={anexos[c.id]} cor={BRAND} onMudou={carregar} podeEditar={podeLancar} />
            </div>
          ))}
          {compras.length > 4 && (
            <button onClick={() => setTodas(t => !t)} className="min-h-11 text-[13.5px] font-bold" style={{ color: BRAND }}>
              {todas ? 'Mostrar menos' : `Ver todas (${compras.length})`}
            </button>
          )}
        </div>
      )}
      {aberto && <CompraPropriedadeSheet propriedade={propriedade} onClose={() => setAberto(false)} onSaved={carregar} />}
    </div>
  );
}
