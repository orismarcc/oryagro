/**
 * ProdutoJanela — um produto da prateleira: quanto tem, "Usei" / "Comprei"
 * (abrem o Anotar já com o produto), contagem à mão e para onde foi.
 */
import React, { useEffect, useState } from 'react';
import { Loader2, Pencil, Scale, ShoppingCart, Sprout, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { addMovimento, loadMovimentos } from '../../hooks/useGestao';
import { hojeLocalISO, ultimoUsoDoInsumo } from '../../hooks/useAtividades';
import { useAnotar } from '../../context/AnotarContext';
import { useToast } from '../../context/ToastContext';
import { ajusteDaContagem, situacaoDe, textoQtd, textoSaldo } from '../../lib/prateleira';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import Recolher from '../inicio/Recolher';
import Recipiente from './Recipiente';

const BRAND = 'var(--color-accent-700)';
const PRIMEIROS = 5;
const unidadeDeUso = (u) => ({ kg: 'g', l: 'mL' }[String(u).toLowerCase()] || u);
const dataCurta = (iso) => String(iso || '').split('-').reverse().join('/');

/** "Cronograma: Poda" → "Poda" */
const motivo = (m) => String(m.observacao || '').replace(/^Cronograma:\s*/i, '').replace(/^Compra:.*$/i, 'Compra')
  || (m.tipo === 'entrada' ? 'Entrada' : 'Uso');

export default function ProdutoJanela({ insumo, onFechar, ...resto }) {
  return (
    <JanelaBaixo aberta={!!insumo} onFechar={onFechar} titulo={insumo?.nome}>
      {insumo && <Conteudo key={insumo.id} insumo={insumo} onFechar={onFechar} {...resto} />}
    </JanelaBaixo>
  );
}

function Conteudo({ insumo, onFechar, onMudou, onEditar, onExcluir, podeEditar, podeExcluir }) {
  const { anotar, versao } = useAnotar();
  const toast = useToast();
  const [historico, setHistorico] = useState(null);
  const [ultimoUso, setUltimoUso] = useState(null); // o que foi feito e em qual lote
  const [contando, setContando] = useState(false);
  const [contado, setContado] = useState('');
  const [confirma, setConfirma] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [todos, setTodos] = useState(false);

  useEffect(() => {
    let cancel = false;
    loadMovimentos(insumo.id).then(r => { if (!cancel) setHistorico(r); });
    ultimoUsoDoInsumo(insumo.id).then(u => { if (!cancel) setUltimoUso(u); });
    return () => { cancel = true; };
  }, [insumo.id, insumo.quantidade, versao]);

  const usei = () => {
    onFechar();
    const cat = ultimoUso?.categoria || (/\bmudas?\b/i.test(insumo.nome) ? 'plantio' : null);
    anotar({
      preenchido: { insumoId: insumo.id, produto: insumo.nome, unidade: unidadeDeUso(insumo.unidade), ...(cat ? { categoria: cat } : {}) },
      perguntarOque: !cat,
      // o lote do último uso; sem ele, nenhum vem marcado (muda no lote errado mudaria o total de plantas)
      loteSugerido: ultimoUso?.plantio_id || '',
    });
  };
  const comprei = () => {
    onFechar();
    anotar({ compra: true, preenchido: { insumoId: insumo.id, produto: insumo.nome, unidade: insumo.unidade } });
  };

  const ajuste = ajusteDaContagem(insumo, contado);
  const salvarContagem = async (e) => {
    e.preventDefault();
    if (!ajuste) { toast.info(contado === '' ? 'Digite quanto tem agora.' : 'É a mesma quantidade que já está no app.'); return; }
    setSalvando(true);
    try {
      const id = await addMovimento({ insumoId: insumo.id, data: hojeLocalISO(), ...ajuste });
      if (!id) { toast.error('Não foi possível salvar a contagem.'); return; }
      toast.success('Estoque corrigido!');
      setContando(false);
      setContado('');
      onMudou();
    } finally { setSalvando(false); }
  };
  const excluir = async () => {
    setSalvando(true);
    try { await onExcluir(insumo); } finally { setSalvando(false); }
  };

  if (confirma) {
    return (
      <div className="pt-1">
        <p className="text-[14px] text-foreground leading-relaxed">
          Excluir <strong>{insumo.nome}</strong> apaga também todo o histórico de entradas e usos dele. As compras continuam no Dinheiro.
          Isso não pode ser desfeito.
        </p>
        <div className="grid grid-cols-2 gap-2.5 mt-5">
          <Pressable tamanho="grande" onClick={() => setConfirma(false)} disabled={salvando}
            className="rounded-2xl text-[14px] font-bold text-foreground" style={{ background: 'var(--color-neutral-200)' }}>Voltar</Pressable>
          <Pressable tamanho="grande" onClick={excluir} disabled={salvando}
            className="rounded-2xl text-[14px] font-bold flex items-center justify-center gap-2"
            style={{ background: 'var(--color-red-100)', color: 'var(--color-red-700)' }}>
            {salvando ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} aria-hidden="true" />} Excluir
          </Pressable>
        </div>
      </div>
    );
  }

  const situacao = situacaoDe(insumo);
  const lista = historico || [];
  return (
    <div>
      <div className="flex items-center gap-4 mb-4">
        <Recipiente insumo={insumo} tamanho={92} />
        <div className="flex-1 min-w-0">
          <p className="text-[13px] text-muted-foreground">{situacao === 'acabou' ? 'Situação' : 'Tem agora'}</p>
          <p className="text-[21px] font-bold leading-tight"
            style={{ color: situacao === 'acabou' ? 'var(--color-red-700)' : situacao === 'acabando' ? 'var(--color-amber-700)' : 'var(--color-text-primary)' }}>
            {textoSaldo(insumo)}
          </p>
          {Number(insumo.quantidade) < 0 && (
            <p className="text-[12.5px] text-muted-foreground">Foi usado {textoQtd(-insumo.quantidade, insumo.unidade)} a mais do que entrou.</p>
          )}
          {Number(insumo.quantidade_minima) > 0 && (
            <p className="text-[12.5px] text-muted-foreground">Avisa quando chegar em {textoQtd(insumo.quantidade_minima, insumo.unidade)}</p>
          )}
        </div>
      </div>

      <div className={`grid gap-2.5 mb-3 ${podeEditar ? 'grid-cols-2' : ''}`}>
        <Pressable tecla tamanho="grande" onClick={usei}
          className="flex items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white" style={{ background: BRAND }}>
          <Sprout size={18} aria-hidden="true" /> Usei
        </Pressable>
        {podeEditar && (
          <Pressable tamanho="grande" onClick={comprei}
            className="flex items-center justify-center gap-2 rounded-2xl text-[15px] font-bold" style={{ background: 'var(--color-neutral-200)', color: 'var(--color-text-primary)' }}>
            <ShoppingCart size={18} aria-hidden="true" /> Comprei
          </Pressable>
        )}
      </div>

      {podeEditar && (
        <>
          <Pressable onClick={() => setContando(v => !v)} aria-expanded={contando}
            className="w-full min-h-11 flex items-center gap-2 text-[14px] font-bold" style={{ color: BRAND }}>
            <Scale size={17} aria-hidden="true" /> Contei e tem outra quantidade
          </Pressable>
          <Recolher aberto={contando}>
            <form onSubmit={salvarContagem} className="rounded-2xl p-3 mb-2" style={{ background: 'var(--color-neutral-100)' }}>
              <label htmlFor="contado" className="block text-[13px] font-semibold text-foreground mb-1.5">Quanto tem de verdade? ({insumo.unidade})</label>
              <div className="flex gap-2">
                <input id="contado" type="number" inputMode="decimal" min="0" step="any" value={contado} placeholder="0"
                  onChange={e => setContado(e.target.value)} className="flex-1 min-w-0 rounded-xl border px-3 h-12 text-[16px] font-bold" />
                <Pressable type="submit" tecla disabled={salvando} className="px-5 h-12 rounded-xl text-[14px] font-bold text-white" style={{ background: BRAND }}>
                  {salvando ? <Loader2 size={17} className="animate-spin" /> : 'Corrigir'}
                </Pressable>
              </div>
              <p className="text-[12.5px] text-muted-foreground mt-2" aria-live="polite">
                {ajuste ? `${ajuste.tipo === 'entrada' ? 'Entra' : 'Sai'} ${textoQtd(ajuste.quantidade, insumo.unidade)} no histórico, sem mexer no Dinheiro.` : 'Use para perda, sobra ou erro de anotação.'}
              </p>
            </form>
          </Recolher>
        </>
      )}

      <p className="text-[14px] font-bold text-foreground mt-3 mb-1">Entradas e usos</p>
      {historico && !lista.length && <p className="text-[13px] text-muted-foreground pb-2">Nada registrado ainda.</p>}
      {(todos ? lista : lista.slice(0, PRIMEIROS)).map(m => {
        const entrou = m.tipo === 'entrada';
        const Icone = entrou ? TrendingUp : TrendingDown;
        return (
          <div key={m.id} className="flex items-center gap-3 py-2.5 border-b border-border-button-default">
            <Icone size={17} className="flex-shrink-0" style={{ color: entrou ? BRAND : 'var(--color-orange-700)' }} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-[13.5px] font-semibold text-foreground truncate">{motivo(m)}</p>
              <p className="text-[12px] text-muted-foreground truncate">{[dataCurta(m.data), m.plantio?.nome].filter(Boolean).join(' · ')}</p>
            </div>
            <p className="text-[13.5px] font-bold flex-shrink-0 tabular-nums" style={{ color: entrou ? BRAND : 'var(--color-orange-700)' }}>
              {entrou ? '+' : '−'}{textoQtd(m.quantidade, insumo.unidade)}
            </p>
          </div>
        );
      })}
      {lista.length > PRIMEIROS && (
        <button type="button" onClick={() => setTodos(v => !v)} className="w-full h-11 text-[13px] font-bold" style={{ color: BRAND }}>
          {todos ? 'Mostrar menos' : `Ver todos (${lista.length})`}
        </button>
      )}

      {(podeEditar || podeExcluir) && (
        <div className="flex gap-2 mt-3">
          {podeEditar && (
            <Pressable onClick={() => onEditar(insumo)} className="flex-1 h-11 flex items-center justify-center gap-2 text-[13.5px] font-semibold text-muted-foreground">
              <Pencil size={15} aria-hidden="true" /> Editar produto
            </Pressable>
          )}
          {podeExcluir && (
            <Pressable onClick={() => setConfirma(true)} className="flex-1 h-11 flex items-center justify-center gap-2 text-[13.5px] font-semibold" style={{ color: 'var(--color-red-700)' }}>
              <Trash2 size={15} aria-hidden="true" /> Excluir
            </Pressable>
          )}
        </div>
      )}
    </div>
  );
}
