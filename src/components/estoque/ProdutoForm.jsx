/**
 * ProdutoForm — cadastra ou edita um produto do estoque. O saldo nunca é
 * gravado aqui: a quantidade inicial entra como movimentação.
 */
import React, { useState } from 'react';
import { addMovimento, upsertInsumo } from '../../hooks/useGestao';
import { hojeLocalISO } from '../../hooks/useAtividades';
import { useToast } from '../../context/ToastContext';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';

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

export default function ProdutoForm({ onClose, onSaved, propriedadeId, existingInsumo = null }) {
  const isEdit = !!existingInsumo;
  const toast = useToast();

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

    if (!row) { setSaving(false); toast.error('Não foi possível salvar o produto. Tente de novo.'); return; }

    // Se estamos cadastrando com quantidade inicial > 0, registra uma
    // movimentação de "entrada" para manter o histórico consistente.
    if (!isEdit && qtd > 0) {
      await addMovimento({
        insumoId: row.id,
        tipo: 'entrada',
        quantidade: qtd,
        observacao: 'Estoque inicial',
        data: hojeLocalISO(),
        plantioId: null,
        precoUnitarioMovimento: precoUnit,   // alimenta o preço médio ponderado
      });
    }

    setSaving(false);
    onSaved(row);
    onClose();
  };

  return (
    <JanelaBaixo aberta onFechar={onClose} titulo={isEdit ? 'Editar produto' : 'Novo produto'}>
      {/* Sugestões rápidas — só no cadastro */}
      {!isEdit && (
        <div className="pt-1 mb-3">
          <p className="text-[13px] font-semibold text-muted-foreground mb-2">
            Sugestões rápidas
          </p>
          <div className="flex flex-wrap gap-1.5 mb-1">
            {INSUMOS_PADRAO.map(s => (
              <button key={s.nome} type="button"
                onClick={() => { setNome(s.nome); setUnidade(s.unidade); }}
                className="text-[13px] px-3 min-h-9 rounded-full font-semibold"
                style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-600)' }}>
                {s.nome}
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">

        {/* Nome */}
        <div>
          <label className="block text-[13px] font-semibold text-foreground">
            Nome do produto
          </label>
          <input type="text" value={nome} onChange={e => setNome(e.target.value)} required
            placeholder="Ex: Ureia 46%"
            className="w-full mt-1 rounded-xl border px-3 h-12 text-[15px] outline-none"
            style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
        </div>

        {/* Unidade */}
        <div>
          <label className="block text-[13px] font-semibold text-foreground">
            Unidade
          </label>
          <select value={unidade} onChange={e => setUnidade(e.target.value)}
            className="w-full mt-1 rounded-xl border px-3 h-12 text-[15px] outline-none"
            style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }}>
            {UNIDADES.map(u => <option key={u}>{u}</option>)}
          </select>
        </div>

        {/* Estoque mínimo — % (padrão) ou valor fixo */}
        <div>
          <label className="block text-[13px] font-semibold text-foreground">
            Estoque mínimo (avisa quando chegar nele)
          </label>
          <div className="flex gap-2 mt-1">
            <div className="flex p-0.5 rounded-xl flex-shrink-0" style={{ background: 'var(--color-neutral-200)' }}>
              {[['percent', '%'], ['valor', unidade]].map(([v, lbl]) => (
                <button key={v} type="button" onClick={() => setMinTipo(v)}
                  className="px-3 py-2 rounded-lg text-[12px] font-bold"
                  style={minTipo === v ? { background: 'var(--color-card)', color: 'var(--color-accent-700)' } : { color: 'var(--color-neutral-500)' }}>
                  {lbl}
                </button>
              ))}
            </div>
            <input type="number" min="0" step="any"
              max={minTipo === 'percent' ? 100 : undefined}
              value={minTipo === 'percent' ? minPct : minVal}
              onChange={e => (minTipo === 'percent' ? setMinPct(e.target.value) : setMinVal(e.target.value))}
              className="flex-1 min-w-0 rounded-xl border px-3 h-12 text-[15px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
          </div>
          <p className="text-[12px] text-muted-foreground mt-1.5 leading-snug">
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
            <label className="block text-[13px] font-semibold text-foreground">
              Quantidade inicial ({unidade})
              <span className="ml-1 normal-case font-normal opacity-60">— opcional</span>
            </label>
            <input type="number" min="0" step="0.01" value={qtdInicial}
              onChange={e => setQtdInicial(e.target.value)} placeholder="0"
              className="w-full mt-1 rounded-xl border px-3 h-12 text-[15px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
            <p className="text-[12px] text-muted-foreground mt-1.5 leading-snug">
              Se já tem este produto guardado, diga quanto. Compra nova é melhor anotar em “Comprei”, que também entra no Dinheiro.
            </p>
          </div>
        )}

        {/* Preço — no cadastro é calculado do valor pago; no edit é direto */}
        {isEdit ? (
          <div>
            <label className="block text-[13px] font-semibold text-foreground">
              Preço unitário (R$) — opcional
            </label>
            <input type="number" min="0" step="0.01" value={preco}
              onChange={e => setPreco(e.target.value)} placeholder="0,00"
              className="w-full mt-1 rounded-xl border px-3 h-12 text-[15px] outline-none"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)' }} />
          </div>
        ) : (
          <div>
            <label className="block text-[13px] font-semibold text-foreground">
              Valor total pago (R$) — opcional
            </label>
            <input type="number" min="0" step="0.01" value={valorPago}
              onChange={e => setValorPago(e.target.value)} placeholder="0,00"
              className="w-full mt-1 rounded-xl border px-3 h-12 text-[15px] outline-none"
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
            <p className="text-[12px] text-muted-foreground mt-1.5 leading-snug">
              Calculado do valor pago ÷ quantidade inicial. Informe a quantidade acima para calcular.
            </p>
          </div>
        )}

        <Pressable type="submit" tecla tamanho="grande" disabled={saving || !nome}
          className="w-full rounded-2xl text-[15px] font-bold text-white disabled:opacity-50"
          style={{ background: 'var(--color-accent-700)' }}>
          {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Adicionar produto'}
        </Pressable>
      </form>
    </JanelaBaixo>
  );
}
