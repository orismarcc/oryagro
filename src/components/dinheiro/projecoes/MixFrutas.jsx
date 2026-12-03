import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Info } from 'lucide-react';
import { podePolpa, comparativoKg, RENDIMENTO_REF } from '../../../lib/projecaoMix';
import { COR_IN_NATURA, COR_POLPA, fmtReais, fmtPreco, fmtPeso, fmtQtd } from './formato';

/**
 * Destino da colheita por cultura: quanto vai fresco (in natura) e quanto vira
 * polpa, com os preços e o rendimento. A projeção junta as duas partes.
 *
 * props:
 *  itens     [{ cultura, mix, periodo: { kg, receitaInNatura, receitaPolpa, receita } }]
 *  onChange  (culturaId, patch) → void
 */
export default function MixFrutas({ itens, onChange }) {
  if (!itens.length) return null;
  return (
    <div className="flex flex-col gap-2.5">
      {itens.map((it, i) => (
        <motion.div
          key={it.cultura.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: i * 0.06 }}
        >
          <CartaoCultura {...it} onChange={(patch) => onChange(it.cultura.id, patch)} />
        </motion.div>
      ))}
    </div>
  );
}

function CartaoCultura({ cultura, mix, periodo, onChange }) {
  const fruta = podePolpa(cultura.id);
  const unidade = cultura.venda?.unidade;
  const porFruto = mix.porFruto;
  const precoNaoEhKg = unidade && unidade !== 'kg' && !porFruto;
  const pctPolpa = mix.pctPolpa;
  const usaPolpa = fruta && pctPolpa > 0;
  const qtdPolpa = periodo.kg * pctPolpa / 100; // kg de fruta (ou frutos) que vão para polpa
  const fator = porFruto ? mix.kgPolpaPorFruto : mix.rendimento / 100;
  const faltaRendimento = porFruto && !mix.kgPolpaPorFrutoInformado;

  return (
    <div className="card px-3.5 py-3">
      <div className="flex items-center gap-2">
        <span className="text-[20px] leading-none">{cultura.emoji}</span>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-bold text-foreground truncate">{cultura.nome}</p>
          <p className="text-[10.5px] text-muted-foreground">{fmtQtd(periodo.kg, porFruto)} no período</p>
        </div>
        <p className="text-[14px] font-extrabold text-accent-700 tabular-nums">{fmtReais(periodo.receita)}</p>
      </div>

      {fruta && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span style={{ color: COR_IN_NATURA }}>{cultura.emoji} In natura {100 - pctPolpa}%</span>
            <span style={{ color: COR_POLPA }}>🧃 Polpa {pctPolpa}%</span>
          </div>
          {/* Barra animada + controle deslizante por cima */}
          <div className="relative mt-1 h-7">
            <div className="absolute inset-x-0 top-2 h-3 rounded-full overflow-hidden flex" style={{ background: 'var(--color-neutral-100)' }}>
              <motion.div style={{ background: COR_IN_NATURA }} animate={{ width: `${100 - pctPolpa}%` }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} />
              <motion.div style={{ background: COR_POLPA }} animate={{ width: `${pctPolpa}%` }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pctPolpa}
              onChange={(e) => onChange({ pctPolpa: Number(e.target.value) })}
              aria-label={`Parte do ${cultura.nome} que vira polpa`}
              className="absolute inset-0 w-full h-7 cursor-pointer mix-range"
            />
          </div>
          <p className="text-[10.5px] text-muted-foreground mt-0.5">
            Arraste para dividir a colheita entre fruta fresca e polpa.
          </p>
        </div>
      )}

      <div className={`mt-3 grid gap-2 ${usaPolpa ? 'grid-cols-3' : 'grid-cols-1'}`}>
        <Campo
          rotulo={porFruto ? 'R$/fruto' : fruta ? 'R$/kg fresco' : 'R$/kg'}
          valor={mix.precoInNatura}
          passo="0.10"
          onChange={(v) => onChange({ precoInNatura: v })}
        />
        {usaPolpa && (
          <>
            <Campo rotulo="R$/kg polpa" valor={mix.precoPolpa} passo="0.10"
              onChange={(v) => onChange({ precoPolpa: v })} />
            {porFruto ? (
              <Campo rotulo="kg polpa/fruto" valor={mix.kgPolpaPorFruto} passo="0.05"
                onChange={(v) => onChange({ kgPolpaPorFruto: v })} />
            ) : (
              <Campo rotulo="Rendimento %" valor={mix.rendimento} passo="1"
                onChange={(v) => onChange({ rendimento: v })} />
            )}
          </>
        )}
      </div>

      {precoNaoEhKg && (
        <Aviso Icon={AlertTriangle}>
          O preço cadastrado desta cultura é por <strong>{unidade}</strong>; esta conta usa <strong>R$ por kg</strong>. Ajuste o valor acima.
        </Aviso>
      )}

      <AnimatePresence initial={false}>
        {usaPolpa && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            style={{ overflow: 'hidden' }}
          >
            {!mix.precoPolpaInformado || faltaRendimento ? (
              <Aviso Icon={AlertTriangle}>
                Informe {!mix.precoPolpaInformado && <>quanto você recebe pelo <strong>kg da polpa</strong></>}
                {!mix.precoPolpaInformado && faltaRendimento && ' e '}
                {faltaRendimento && <>quantos <strong>kg de polpa saem de 1 fruto</strong> (pese a polpa de alguns frutos)</>}
                {' '}— sem isso a parte da polpa fica em R$ 0.
              </Aviso>
            ) : (
              <Comparativo cultura={cultura} mix={mix} />
            )}
            <p className="mt-1.5 text-[10px] text-muted-foreground flex items-start gap-1">
              <Info size={11} className="mt-px flex-shrink-0" />
              {porFruto
                ? 'Polpa por fruto: pese a polpa de alguns frutos e divida pelo número de frutos.'
                : mix.rendimentoInformado
                ? 'Rendimento informado por você.'
                : RENDIMENTO_REF[cultura.id]
                  ? `Rendimento: ${RENDIMENTO_REF[cultura.id].fonte}. Troque pelo seu.`
                  : 'Rendimento sem referência para esta fruta: informe o seu (kg de polpa ÷ kg de fruta).'}
            </p>
            <p className="text-[10px] text-muted-foreground">
              {porFruto ? fmtQtd(qtdPolpa, true) : `${fmtPeso(qtdPolpa)} de fruta`} → {fmtPeso(qtdPolpa * fator)} de polpa ·
              {' '}fresco {fmtReais(periodo.receitaInNatura)} + polpa {fmtReais(periodo.receitaPolpa)}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** "1 kg de fruta rende…" — duas barrinhas e o preço de empate da polpa. */
function Comparativo({ cultura, mix }) {
  const c = comparativoKg(mix);
  const max = Math.max(c.porKgInNatura, c.porKgPolpa, 0.01);
  const base = mix.porFruto ? 'por fruto' : 'por kg de fruta';
  const frase = c.melhor === 'polpa'
    ? `Hoje a polpa paga mais ${base}.`
    : c.melhor === 'inNatura'
      ? `Hoje vender ${mix.porFruto ? 'o fruto inteiro' : 'fresco'} paga mais ${base}.`
      : `Os dois destinos pagam o mesmo.`;
  return (
    <div className="mt-2.5 rounded-xl px-3 py-2.5" style={{ background: 'var(--color-neutral-50)', border: '1px solid var(--color-neutral-200)' }}>
      <p className="text-[11px] font-semibold text-foreground mb-1.5">
        {mix.porFruto ? `1 ${cultura.nome.toLowerCase()} rende:` : `1 kg de ${cultura.nome.toLowerCase()} rende:`}
      </p>
      <BarraKg rotulo={mix.porFruto ? 'Inteiro' : 'Fresco'} valor={c.porKgInNatura} max={max} cor={COR_IN_NATURA} />
      <BarraKg rotulo="Em polpa" valor={c.porKgPolpa} max={max} cor={COR_POLPA} />
      <p className="mt-1.5 text-[10.5px] text-muted-foreground leading-snug">
        {frase} A polpa empata com o fresco quando o kg dela vale <strong className="text-foreground">{fmtPreco(c.precoEmpate)}</strong>
        {' '}(sem contar processamento, embalagem e frio).
      </p>
    </div>
  );
}

function BarraKg({ rotulo, valor, max, cor }) {
  return (
    <div className="flex items-center gap-2 mt-1">
      <span className="w-14 text-[10.5px] text-muted-foreground flex-shrink-0">{rotulo}</span>
      <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--color-neutral-200)' }}>
        <motion.div className="h-full rounded-full" style={{ background: cor }}
          initial={{ width: 0 }} animate={{ width: `${(valor / max) * 100}%` }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} />
      </div>
      <span className="w-16 text-right text-[11px] font-bold text-foreground tabular-nums">{fmtPreco(valor)}</span>
    </div>
  );
}

function Campo({ rotulo, valor, passo, onChange }) {
  return (
    <label className="flex flex-col gap-0.5 min-w-0">
      <span className="text-[10px] font-semibold text-muted-foreground truncate">{rotulo}</span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step={passo}
        value={Number.isFinite(valor) && valor > 0 ? valor : ''}
        placeholder="0"
        onChange={(e) => {
          const v = parseFloat(String(e.target.value).replace(',', '.'));
          onChange(Number.isFinite(v) ? v : 0);
        }}
        className="w-full rounded-lg px-2 py-1.5 text-[13px] font-bold text-right tabular-nums outline-none"
      />
    </label>
  );
}

function Aviso({ Icon, children }) {
  return (
    <p className="mt-2 text-[10.5px] leading-snug flex items-start gap-1.5 rounded-lg px-2.5 py-2"
      style={{ background: 'color-mix(in srgb, var(--color-orange-500) 9%, transparent)', color: 'var(--color-orange-800)' }}>
      <Icon size={12} className="mt-px flex-shrink-0" />
      <span>{children}</span>
    </p>
  );
}
