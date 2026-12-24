/** ContaLote — a conta de um lote: gastou × vendeu com a barra; tocar mostra de onde vem cada valor. */
import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import Recolher from '../inicio/Recolher';
import Pressable from '../movimento/Pressable';
import { fmtBRL, formatDateBR, getCultura } from '../finance/helpers';
import { nomeDaDespesa } from '../../lib/despesasCategoria';
import BarraConta from './BarraConta';
import IconeCultura from '../IconeCultura';

const PRIMEIROS = 5;

function Itens({ titulo, total, itens, cor }) {
  const [todos, setTodos] = useState(false);
  if (!itens.length) return null;
  const mostrar = todos ? itens : itens.slice(0, PRIMEIROS);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2 text-[13px] font-bold" style={{ color: cor }}>
        <span>{titulo}</span><span className="tabular-nums">{fmtBRL(total)}</span>
      </p>
      <div className="mt-1 divide-y divide-neutral-200">
        {mostrar.map((i) => (
          <div key={i.id} className="flex items-center gap-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-foreground leading-snug">{i.nome}</p>
              <p className="text-[12px] text-muted-foreground leading-snug">{i.sub}</p>
            </div>
            <span className="text-[13px] font-bold text-foreground tabular-nums flex-shrink-0">{fmtBRL(i.valor)}</span>
          </div>
        ))}
      </div>
      {itens.length > PRIMEIROS && (
        <button type="button" onClick={() => setTodos((t) => !t)} aria-expanded={todos}
          className="w-full min-h-11 text-[13px] font-bold text-accent-700">
          {todos ? 'Mostrar menos' : `Ver os ${itens.length}`}
        </button>
      )}
    </div>
  );
}

const soma = (itens) => itens.reduce((s, i) => s + (Number(i.valor) || 0), 0);
const recentes = (rows) => [...rows].sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

export default function ContaLote({ conta, modo, onAbrirLote }) {
  const [aberto, setAberto] = useState(false);
  const { lote } = conta;
  const cultura = getCultura(lote.cultura_id);
  const cor = cultura?.cor || 'var(--color-accent-700)';

  const vendas = recentes(conta.vendas).map((v) => ({
    id: v.id, valor: v.valor, nome: `${Number(v.quantidade || 0).toLocaleString('pt-BR')} ${v.unidade || ''} × ${fmtBRL(v.preco_unitario)}`,
    sub: [formatDateBR(v.data), v.destino].filter(Boolean).join(' · '),
  }));
  const gastos = recentes(conta.despesas).map((d) => ({
    id: d.id, valor: d.valor, nome: nomeDaDespesa(d),
    sub: [formatDateBR(d.data), nomeDaDespesa(d) !== d.subcategoria ? d.subcategoria || d.categoria : null, d.prestador].filter(Boolean).join(' · '),
  }));
  const usados = recentes(conta.movimentos).map((m) => ({
    id: m.id, valor: m.custo, nome: m.estoque_insumos?.nome || 'Produto',
    sub: `${formatDateBR(m.data)} · ${Number(m.quantidade || 0).toLocaleString('pt-BR')} ${m.estoque_insumos?.unidade || ''}`,
  }));

  return (
    <div className="card overflow-hidden">
      <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} className="w-full text-left px-4 pt-3.5 pb-3">
        <span className="flex items-center gap-3 mb-2.5">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-[20px]" aria-hidden="true"
            style={{ background: `color-mix(in srgb, ${cor} 16%, transparent)` }}><IconeCultura id={cultura?.id} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-bold text-foreground leading-snug">{lote.nome}</span>
            <span className="block text-[12px] text-muted-foreground">
              {[cultura?.nome !== lote.nome ? cultura?.nome : null, lote.status === 'ativo' ? null : 'concluído',
                conta.vendido > 0 ? `vendeu ${fmtBRL(conta.vendido)}` : null].filter(Boolean).join(' · ') || 'gastou até agora'}
            </span>
          </span>
          <span className="text-[16px] font-bold text-foreground tabular-nums flex-shrink-0">{fmtBRL(conta.gasto)}</span>
          <ChevronDown size={17} aria-hidden="true"
            className={`flex-shrink-0 text-muted-foreground transition-transform duration-300 ${aberto ? 'rotate-180' : ''}`} />
        </span>
        <BarraConta conta={conta} />
      </button>

      <Recolher aberto={aberto}>
        <div className="px-4 pt-3 pb-3 flex flex-col gap-4 border-t border-neutral-200">
          {conta.anos.length > 1 && (
            <div className="flex flex-col gap-1">
              {conta.anos.map((a) => (
                <p key={a.periodo} className="flex items-baseline gap-2 text-[13px] text-muted-foreground">
                  <strong className="text-foreground">{modo === 'safra' ? `Safra ${a.periodo}` : a.periodo}</strong>
                  <span className="flex-1 text-right">gastou {fmtBRL(a.gasto)}{a.vendido > 0 ? ` · vendeu ${fmtBRL(a.vendido)}` : ''}</span>
                </p>
              ))}
            </div>
          )}
          <Itens titulo="Vendeu" total={soma(vendas)} itens={vendas} cor="var(--color-accent-700)" />
          <Itens titulo="Gastou" total={soma(gastos)} itens={gastos} cor="var(--color-orange-700)" />
          <Itens titulo="Usou do estoque (sem compra lançada)" total={soma(usados)} itens={usados} cor="var(--color-orange-700)" />
          {conta.maoObra > 0 && (
            <p className="flex items-baseline justify-between text-[13px] font-bold text-orange-700">
              <span>Mão de obra</span><span className="tabular-nums">{fmtBRL(conta.maoObra)}</span>
            </p>
          )}
          {onAbrirLote && (
            <Pressable tamanho="grande" onClick={() => onAbrirLote(lote)}
              className="rounded-xl flex items-center justify-center gap-1.5 text-[14px] font-bold text-accent-700 bg-accent-50">
              Abrir o lote <ChevronRight size={16} aria-hidden="true" />
            </Pressable>
          )}
        </div>
      </Recolher>
    </div>
  );
}
