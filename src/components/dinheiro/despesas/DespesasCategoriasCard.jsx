import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PieChart, ChevronDown, Lightbulb } from 'lucide-react';
import { agruparPorCategoria, serieMensal } from '../../../lib/despesasCategoria';
import NumeroAnimado from '../projecoes/NumeroAnimado';
import { fmtReais, fmtPreco } from '../projecoes/formato';
import { corCategoria, tom } from './cores';
import RoscaCategorias from './RoscaCategorias';
import MesAMes from './MesAMes';

const mola = { duration: 0.7, ease: [0.16, 1, 0.3, 1] };
const ITENS_VISIVEIS = 5;
const fmtPct = (v) => (v > 0 && v < 1 ? '<1%' : `${Math.round(v)}%`);

const fmtData = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : '';
};

/**
 * "Para onde vai o dinheiro": despesas por categoria (rosca + lista) e, ao
 * abrir a categoria, por subcategoria e lançamento; embaixo, mês a mês.
 *
 * props:
 *  despesas       despesas já filtradas (período/propriedade/cultura), sem compra "mãe"
 *  nomeLote       (plantioId) => nome do lote
 *  rotuloPeriodo  texto do período filtrado
 */
export default function DespesasCategoriasCard({ despesas, nomeLote = () => '', rotuloPeriodo }) {
  const dados = useMemo(() => agruparPorCategoria(despesas), [despesas]);
  const serie = useMemo(() => serieMensal(despesas, 12), [despesas]);
  const [escolhida, setSelecionada] = useState(null);
  const [subAberta, setSubAberta] = useState(null);

  if (!dados.n) return null;
  const { categorias, total } = dados;
  // Trocou o filtro e a categoria escolhida sumiu → nenhuma escolhida.
  const selecionada = categorias.some((c) => c.nome === escolhida) ? escolhida : null;
  const maxCat = categorias[0].total;
  const topo = categorias[0];
  const topoSub = topo.subcategorias[0];

  const escolher = (nome) => {
    setSelecionada(nome);
    setSubAberta(null);
  };

  return (
    <motion.div
      className="card px-4 pt-3.5 pb-3"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-accent-700">
            <PieChart size={13} /> Para onde vai o dinheiro
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {dados.n} despesa{dados.n > 1 ? 's' : ''} · {rotuloPeriodo}
          </p>
        </div>
        <NumeroAnimado valor={total} formatar={fmtReais}
          className="text-[20px] leading-tight font-extrabold text-foreground tabular-nums" />
      </div>

      {/* Leitura rápida */}
      <motion.p
        className="mt-2 flex gap-1.5 text-[11px] leading-snug text-foreground rounded-xl px-2.5 py-2"
        style={{ background: tom(corCategoria(topo.nome, 0), 8) }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
      >
        <Lightbulb size={13} className="flex-shrink-0 mt-px" style={{ color: corCategoria(topo.nome, 0) }} />
        <span>
          <strong>{topo.nome}</strong> leva {Math.round(topo.pct)}% do gasto
          {topoSub && topo.subcategorias.length > 1
            ? <> — {topoSub.pct > 50 ? 'a maior parte' : 'principalmente'} em <strong>{topoSub.nome}</strong> ({fmtReais(topoSub.total)}, {Math.round(topoSub.pct)}%).</>
            : '.'}
        </span>
      </motion.p>

      <div className="mt-3">
        <RoscaCategorias categorias={categorias} total={total} selecionada={selecionada} onSelecionar={escolher} />
      </div>

      {/* Categorias → subcategorias → lançamentos */}
      <div className="mt-3 flex flex-col gap-1">
        {categorias.map((c, i) => {
          const cor = corCategoria(c.nome, i);
          const aberta = selecionada === c.nome;
          const apagada = selecionada && !aberta;
          return (
            <div key={c.nome} className="rounded-xl transition-colors" style={{ background: aberta ? tom(cor, 7) : 'transparent' }}>
              <button
                type="button"
                onClick={() => escolher(aberta ? null : c.nome)}
                className="w-full text-left px-2 py-1.5"
                aria-expanded={aberta}
                style={{ opacity: apagada ? 0.5 : 1, transition: 'opacity 0.2s' }}
              >
                <div className="flex items-center gap-2 text-[11.5px]">
                  <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: cor }} />
                  <span className="flex-1 min-w-0 font-semibold text-foreground truncate">{c.nome}</span>
                  <span className="text-[10px] text-muted-foreground tabular-nums">{fmtPct(c.pct)}</span>
                  <span className="font-bold text-foreground tabular-nums">{fmtReais(c.total)}</span>
                  <ChevronDown size={13} className="text-muted-foreground flex-shrink-0"
                    style={{ transform: aberta ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                </div>
                <div className="mt-1 ml-[18px] h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-neutral-100)' }}>
                  <motion.div className="h-full rounded-full" style={{ background: cor }}
                    initial={{ width: 0 }} animate={{ width: `${(c.total / maxCat) * 100}%` }}
                    transition={{ ...mola, delay: 0.2 + i * 0.05 }} />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {aberta && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div className="px-2 pb-2 pt-0.5 flex flex-col gap-1.5">
                      <p className="text-[10px] text-muted-foreground ml-[18px]">
                        {c.n} lançamento{c.n > 1 ? 's' : ''} · {c.subcategorias.length} subcategoria{c.subcategorias.length > 1 ? 's' : ''}
                      </p>
                      {c.subcategorias.map((s, k) => {
                        const subAbertaAqui = subAberta === s.nome;
                        return (
                          <div key={s.nome} className="ml-[18px]">
                            <button type="button" className="w-full text-left"
                              onClick={() => setSubAberta(subAbertaAqui ? null : s.nome)} aria-expanded={subAbertaAqui}>
                              <div className="flex items-center gap-2 text-[11px]">
                                <span className="flex-1 min-w-0 text-foreground truncate">
                                  {s.nome} <span className="text-muted-foreground">· {s.n}</span>
                                </span>
                                <span className="text-[10px] text-muted-foreground tabular-nums">{fmtPct(s.pct)}</span>
                                <span className="font-semibold text-foreground tabular-nums">{fmtPreco(s.total)}</span>
                              </div>
                              <div className="mt-0.5 h-2 rounded-full overflow-hidden" style={{ background: tom(cor, 12) }}>
                                <motion.div className="h-full rounded-full" style={{ background: tom(cor, 100 - Math.min(k, 4) * 14) }}
                                  initial={{ width: 0 }} animate={{ width: `${s.pct}%` }}
                                  transition={{ ...mola, delay: 0.05 + k * 0.06 }} />
                              </div>
                            </button>

                            <AnimatePresence initial={false}>
                              {subAbertaAqui && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  style={{ overflow: 'hidden' }}
                                >
                                  <div className="mt-1 rounded-lg bg-white divide-y divide-neutral-100" style={{ border: '1px solid var(--color-neutral-200)' }}>
                                    {s.itens.slice(0, ITENS_VISIVEIS).map((d) => (
                                      <div key={d.id} className="flex items-center gap-2 px-2.5 py-1.5">
                                        <div className="flex-1 min-w-0">
                                          <p className="text-[10.5px] font-semibold text-foreground truncate">
                                            {d.descricao || d.prestador || s.nome}
                                          </p>
                                          <p className="text-[9.5px] text-muted-foreground truncate">
                                            {[fmtData(d.data), d.plantio_id ? nomeLote(d.plantio_id) : 'Propriedade'].filter(Boolean).join(' · ')}
                                          </p>
                                        </div>
                                        <span className="text-[10.5px] font-bold text-foreground tabular-nums">{fmtPreco(d.valor)}</span>
                                      </div>
                                    ))}
                                    {s.itens.length > ITENS_VISIVEIS && (
                                      <p className="px-2.5 py-1.5 text-[9.5px] text-muted-foreground">
                                        e mais {s.itens.length - ITENS_VISIVEIS} lançamento(s) menores
                                      </p>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <MesAMes serie={serie} categorias={categorias} selecionada={selecionada} />

      <p className="mt-3 text-[10px] text-muted-foreground leading-snug">
        Despesas lançadas (compras, serviços, mão de obra lançada como despesa). Compra da propriedade dividida entre
        lotes conta uma vez só. Toque numa categoria para ver as subcategorias e os lançamentos.
      </p>
    </motion.div>
  );
}
