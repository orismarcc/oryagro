import React, { useState, useEffect, useCallback } from 'react';
import { useToast } from '../../context/ToastContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Plus, Trash2, Receipt, PackagePlus, Pencil, X, Check, Paperclip, Home } from 'lucide-react';
import {
  CATEGORIAS_DESPESA,
  registrarCompra,
  updateDespesa,
  loadDespesasByLote,
  deleteDespesa,
  getUnidade,
} from '../../hooks/useDespesas';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { loadEstoque } from '../../hooks/useGestao';
import { today, formatDatePtBR, fmtBRL, fmtNumber } from './shared';
import {
  loadMembros, loadRateios, loadComprovantes, salvarRateio, uploadComprovante,
} from '../../hooks/useRateio';
import RateioEditor from '../rateio/RateioEditor';
import DespesaExtras from '../rateio/DespesaExtras';
import QuemPagouCard from '../rateio/QuemPagouCard';
import NotaCompraCard from '../rateio/NotaCompraCard';
import ParcelamentoInfo from '../rateio/ParcelamentoInfo';
import { loadParcelas } from '../../hooks/useParcelamento';
import { colapsarRateio } from '../../lib/parcelamento';
import { buscarGrupos } from '../../lib/despesasBusca';
import { SearchField } from '@/components/base/search-field/search-field';
import { soSocios } from '../../lib/rateio';

const RATEIO_VAZIO = { linhas: [], pagadorId: '' };

function TabDespesas({ lote, cor, canDelete }) {
  const SAFE_BOTTOM = 'calc(env(safe-area-inset-bottom, 0px) + 84px)';
  const toast = useToast();

  const [registros, setRegistros] = useState([]);
  const [busca, setBusca] = useState('');            // localizar item por nome/descrição
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [editId, setEditId] = useState(null); // despesa em edição (null = modo adicionar)
  // Sócios do lote e a divisão de cada despesa entre eles
  const [membros, setMembros] = useState([]);           // só sócios (dividem as despesas)
  const [todosMembros, setTodosMembros] = useState([]); // + quem só tem acesso
  const [rateioForm, setRateioForm] = useState(RATEIO_VAZIO);
  const [rateios, setRateios] = useState({});
  const [anexos, setAnexos] = useState({});
  const [parcelas, setParcelas] = useState({}); // compra a prazo: { [despesaId]: parcela[] }
  const [arquivos, setArquivos] = useState([]); // comprovantes escolhidos no formulário

  const [form, setForm] = useState({
    data: today(),
    categoria: CATEGORIAS_DESPESA[0].label,
    subcategoria: '',
    produto: '',
    quantidade: '',
    unidade: getUnidade(CATEGORIAS_DESPESA[0].label, ''),
    descricao: '',
    prestador: '',
    valor: '',
    observacao: '',
  });

  // Estoque integration state
  const CATS_COM_ESTOQUE = ['Insumos Agrícolas', 'Embalagem e Comercialização'];
  const showEstoqueToggle = CATS_COM_ESTOQUE.includes(form.categoria);
  const [estoqueForm, setEstoqueForm] = useState({
    enabled: false,
    nomeInsumo: '',
  });

  const subcats = CATEGORIAS_DESPESA.find(c => c.label === form.categoria)?.subcategorias || [];

  // Auto-update unidade when categoria or subcategoria changes
  useEffect(() => {
    setForm(f => ({ ...f, unidade: getUnidade(f.categoria, f.subcategoria) }));
  }, [form.categoria, form.subcategoria]);

  // When categoria changes to one without estoque, disable toggle
  useEffect(() => {
    if (!CATS_COM_ESTOQUE.includes(form.categoria)) {
      setEstoqueForm(e => ({ ...e, enabled: false }));
    }
  }, [form.categoria]);

  // Pre-fill nome insumo com o PRODUTO (título) informado; se vazio, cai para
  // subcategoria/categoria. Assim o item de estoque deixa de ser genérico.
  useEffect(() => {
    if (!estoqueForm.enabled) return;
    setEstoqueForm(e => ({
      ...e,
      nomeInsumo: form.produto || form.subcategoria || form.categoria,
    }));
  }, [form.produto, form.subcategoria, form.categoria, estoqueForm.enabled]);

  // Só a primeira carga mostra o spinner; recargas (quitar, anexar) são silenciosas.
  const fetchRegistros = useCallback(async () => {
    try {
      const [data, ms] = await Promise.all([loadDespesasByLote(lote.id), loadMembros(lote.id)]);
      setRegistros(data ?? []);
      setMembros(soSocios(ms));
      setTodosMembros(ms);
      const ids = (data ?? []).map(d => d.id);
      const [rs, an, ps] = await Promise.all([loadRateios(ids), loadComprovantes(ids), loadParcelas(ids)]);
      setRateios(rs);
      setAnexos(an);
      setParcelas(ps);
    } finally {
      setLoading(false);
    }
  }, [lote.id]);

  useEffect(() => { fetchRegistros(); }, [fetchRegistros]);

  // Realtime: any INSERT/UPDATE/DELETE in despesas for this lote refreshes the list
  useRealtimeSync('despesas', fetchRegistros, { column: 'plantio_id', value: lote.id });

  const handleAdd = async () => {
    if (!form.data || !form.valor || parseFloat(form.valor) <= 0) return;
    setSaving(true);
    try {
      // Mesma regra do Anotar → Compra: despesa + entrada no estoque (reaproveita
      // o item com o mesmo nome/unidade; o saldo e o mínimo são do banco).
      const estoque = estoqueForm.enabled ? await loadEstoque(lote.propriedade_id || null) : [];
      const r = await registrarCompra({
        plantioId:     lote.id,
        propriedadeId: lote.propriedade_id || null,
        categoria:     form.categoria,
        subcategoria:  form.subcategoria,
        produto:       form.produto,
        quantidade:    form.quantidade,
        unidade:       form.unidade,
        descricao:     form.descricao,
        prestador:     form.prestador,
        valor:         form.valor,
        data:          form.data,
        observacao:    form.observacao,
        entradaEstoque: estoqueForm.enabled && !!estoqueForm.nomeInsumo.trim(),
        nomeInsumo:    estoqueForm.nomeInsumo,
        estoque,
      });
      if (!r.ok) {
        toast.error(r.motivo === 'unidade'
          ? `A unidade não converte para a do estoque (${r.unidadeEstoque}).`
          : 'Erro ao salvar despesa. Tente novamente.');
        return;
      }
      if (r.offline) toast.info('Sem sinal: a despesa foi salva no aparelho e sobe quando a conexão voltar.');
      else await gravarExtras(r.despesaId);
      await fetchRegistros();
      resetForm();
      setEstoqueForm({ enabled: false, nomeInsumo: '' });
    } catch {
      toast.error('Erro ao salvar despesa. Verifique sua conexão.');
    } finally {
      setSaving(false);
    }
  };

  // Divisão entre os sócios + comprovantes escolhidos no formulário.
  const gravarExtras = async (despesaId) => {
    if (!despesaId) return;
    if (membros.length && rateioForm.linhas.length) {
      const ok = await salvarRateio(despesaId, rateioForm.linhas, rateioForm.pagadorId || null);
      if (!ok) toast.error('A despesa foi salva, mas a divisão entre os sócios não. Edite para tentar de novo.');
    }
    for (const f of arquivos) {
      const up = await uploadComprovante(despesaId, f);
      if (!up || up.erro) toast.error(`O comprovante "${f.name}" não subiu (use foto ou PDF de até 10 MB).`);
    }
  };

  // Preenche o formulário com a despesa e entra em modo de edição.
  const startEdit = (r) => {
    setConfirmDeleteId(null);
    setEditId(r.id);
    setArquivos([]);
    // despesa parcelada tem um pedaço por sócio por parcela: soma numa linha por sócio
    const atual = colapsarRateio(rateios[r.id] || []).map(l => ({ membro_id: l.membroId, valor: l.valor, status: l.status, coberto_por: l.cobertoPor }));
    setRateioForm(atual.length
      ? {
          pagadorId: r.pagador_membro_id || '',
          linhas: membros.map(m => {
            const x = atual.find(a => a.membro_id === m.id);
            return { membroId: m.id, nome: m.nome, valor: x ? Number(x.valor) : 0, status: x?.status || 'pago', incluido: !!x, cobertoPor: x?.coberto_por || [] };
          }),
        }
      : RATEIO_VAZIO);
    setEstoqueForm({ enabled: false, nomeInsumo: '' });
    setForm({
      data:         r.data || today(),
      categoria:    r.categoria || CATEGORIAS_DESPESA[0].label,
      subcategoria: r.subcategoria || '',
      produto:      r.produto || '',
      quantidade:   r.quantidade != null ? String(r.quantidade) : '',
      unidade:      r.unidade || getUnidade(r.categoria, r.subcategoria),
      descricao:    r.descricao || '',
      prestador:    r.prestador || '',
      valor:        r.valor != null ? String(r.valor) : '',
      observacao:   r.observacao || '',
    });
    // leva o formulário para a vista (fica no topo da aba)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => { setRateioForm(RATEIO_VAZIO); setArquivos([]); setForm({
    data: today(),
    categoria: CATEGORIAS_DESPESA[0].label,
    subcategoria: '',
    produto: '',
    quantidade: '',
    unidade: getUnidade(CATEGORIAS_DESPESA[0].label, ''),
    descricao: '',
    prestador: '',
    valor: '',
    observacao: '',
  }); };

  const cancelEdit = () => { setEditId(null); resetForm(); };

  // Salva as alterações de uma despesa existente.
  const handleSave = async () => {
    if (!editId || !form.data || !form.valor || parseFloat(form.valor) <= 0) return;
    setSaving(true);
    try {
      const updated = await updateDespesa(editId, {
        categoria:    form.categoria,
        subcategoria: form.subcategoria || null,
        produto:      form.produto || null,
        quantidade:   form.quantidade || null,
        unidade:      form.quantidade ? form.unidade : null,
        descricao:    form.descricao || null,
        prestador:    form.prestador || null,
        valor:        parseFloat(form.valor),
        data:         form.data,
        observacao:   form.observacao || null,
      });
      if (!updated) { toast.error('Erro ao salvar. Tente novamente.'); return; }
      await gravarExtras(editId);
      // atualização otimista + refetch (o realtime também sincroniza)
      setRegistros(prev => prev.map(r => (r.id === editId ? { ...r, ...updated } : r)));
      cancelEdit();
      await fetchRegistros();
      toast.success('Despesa atualizada!');
    } catch {
      toast.error('Erro ao salvar despesa. Verifique sua conexão.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      // A entrada no estoque vinculada é estornada pelo banco (gatilho).
      await deleteDespesa(id);
      setRegistros(prev => prev.filter(r => r.id !== id));
    } catch {
      toast.error('Erro ao excluir despesa.');
    }
    setConfirmDeleteId(null);
  };

  // Quem adiantou o dinheiro pode estar fora da divisão: o nome vem dos membros do lote.
  const nomePagador = (r) => todosMembros.find(m => m.id === r.pagador_membro_id)?.nome;

  const grupos = buscarGrupos(registros, busca);
  const editandoParcelada = !!(editId && parcelas[editId]?.length);
  const totalDespesas = registros.reduce((s, r) => s + (r.valor ?? 0), 0);

  // Group by category for summary display
  const porCategoria = registros.reduce((acc, r) => {
    acc[r.categoria] = (acc[r.categoria] || 0) + (r.valor ?? 0);
    return acc;
  }, {});

  return (
    <div
      className="px-4 pt-5 max-w-2xl mx-auto overflow-y-auto"
      style={{ paddingBottom: SAFE_BOTTOM, scrollbarWidth: 'none' }}
    >
      {/* Total summary */}
      {registros.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="card p-4 mb-5"
          style={{ borderColor: `color-mix(in srgb, ${cor} 19%, transparent)` }}
        >
          <p className="section-label mb-1">Total Despesas</p>
          <p className="text-[22px] font-black" style={{ color: cor }}>{fmtBRL(totalDespesas)}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">{registros.length} registro{registros.length !== 1 ? 's' : ''}</p>

          {/* Category breakdown */}
          {Object.entries(porCategoria).length > 1 && (
            <div className="mt-3 space-y-1 border-t pt-3" style={{ borderColor: `color-mix(in srgb, ${cor} 13%, transparent)` }}>
              {Object.entries(porCategoria).map(([cat, val]) => (
                <div key={cat} className="flex justify-between items-center">
                  <span className="text-[11px] text-muted-foreground truncate flex-1 mr-2">{cat}</span>
                  <span className="text-[11px] font-bold flex-shrink-0" style={{ color: cor }}>{fmtBRL(val)}</span>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* Quanto cada sócio colocou (R$, %, falta e diferença) */}
      <QuemPagouCard despesas={registros} rateios={rateios} membros={todosMembros} cor={cor} />

      {/* Form */}
      <p className="section-label mb-3">{editId ? 'Editar Despesa' : 'Registrar Despesa'}</p>
      <div className="card p-4 mb-5" style={editId ? { boxShadow: `0 0 0 2px color-mix(in srgb, ${cor} 33%, transparent)` } : undefined}>
        {editId && (
          <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-[12px] font-semibold"
            style={{ background: `color-mix(in srgb, ${cor} 7%, transparent)`, color: cor }}>
            <Pencil size={13} /> Editando uma despesa já registrada — altere e clique em “Salvar alterações”.
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Data</label>
            <input
              type="date"
              value={form.data}
              onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
              className="w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Valor (R$)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="0,00"
              value={form.valor}
              onChange={e => setForm(f => ({ ...f, valor: e.target.value }))}
              disabled={editandoParcelada}
              className="w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2 disabled:opacity-60"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
            />
            {editandoParcelada && (
              <p className="text-[10.5px] text-muted-foreground mt-1">Compra parcelada: o valor é o total das parcelas — mude em “Parcelamento” no cartão.</p>
            )}
          </div>
        </div>

        <div className="mb-3">
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Categoria</label>
          <select
            value={form.categoria}
            onChange={e => setForm(f => ({ ...f, categoria: e.target.value, subcategoria: '' }))}
            className="w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2"
            style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
          >
            {CATEGORIAS_DESPESA.map(c => (
              <option key={c.label} value={c.label}>{c.label}</option>
            ))}
          </select>
        </div>

        {subcats.length > 0 && (
          <div className="mb-3">
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Subcategoria (opcional)</label>
            <select
              value={form.subcategoria}
              onChange={e => setForm(f => ({ ...f, subcategoria: e.target.value }))}
              className="w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
            >
              <option value="">Selecionar…</option>
              {subcats.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}

        {/* Produto (nome/título) — vira o nome do item no estoque, para não ficar
            genérico. Ex.: "Superfosfato Simples 18%" em vez de "Fertilizantes". */}
        <div className="mb-3">
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
            Produto (nome do que comprou)
          </label>
          <input
            type="text"
            placeholder="Ex: Superfosfato Simples 18% — Marca X"
            value={form.produto}
            onChange={e => setForm(f => ({ ...f, produto: e.target.value }))}
            className="w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2"
            style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
          />
          <p className="text-[10.5px] text-muted-foreground mt-1">
            É o nome que aparece no lançamento e no estoque. Deixe em branco para usar a categoria.
          </p>
        </div>

        {/* Quantidade + unidade auto */}
        <div className="mb-3">
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
            Quantidade (opcional)
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              min="0"
              step="any"
              placeholder="0"
              value={form.quantidade}
              onChange={e => setForm(f => ({ ...f, quantidade: e.target.value }))}
              className="flex-1 rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
            />
            <input
              type="text"
              value={form.unidade}
              onChange={e => setForm(f => ({ ...f, unidade: e.target.value }))}
              className="w-[64px] rounded-xl border px-3 py-2.5 text-[13px] font-bold text-center focus:outline-none focus:ring-2"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor, color: cor }}
              placeholder="un"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Descrição (opcional)</label>
            <input
              type="text"
              placeholder="Ex: Capina geral"
              value={form.descricao}
              onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
              className="w-full rounded-xl border px-3 py-2.5 text-[13px] focus:outline-none focus:ring-2"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Prestador (opcional)</label>
            <input
              type="text"
              placeholder="Ex: João Silva"
              value={form.prestador}
              onChange={e => setForm(f => ({ ...f, prestador: e.target.value }))}
              className="w-full rounded-xl border px-3 py-2.5 text-[13px] focus:outline-none focus:ring-2"
              style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
            />
          </div>
        </div>

        {/* Divisão entre os sócios do lote (cadastrados na aba Lote) */}
        <RateioEditor key={editId || 'novo'} membros={membros} total={form.valor} value={rateioForm} onChange={setRateioForm} cor={cor} />

        {/* Comprovante de pagamento (foto ou PDF) */}
        <div className="mb-3">
          <label className="flex items-center gap-2 w-full rounded-xl border border-dashed px-3 py-2.5 text-[13px] font-semibold cursor-pointer"
            style={{ borderColor: `color-mix(in srgb, ${cor} 38%, transparent)`, color: cor }}>
            <Paperclip size={15} />
            {arquivos.length ? `${arquivos.length} comprovante(s) escolhido(s)` : 'Anexar comprovante (foto ou PDF)'}
            <input type="file" accept="image/*,application/pdf" multiple hidden
              onChange={e => { setArquivos([...(e.target.files || [])]); e.target.value = ''; }} />
          </label>
        </div>

        {/* Estoque toggle — só aparece para categorias relevantes, e não na edição
            (a vinculação com o estoque é feita apenas ao registrar a despesa). */}
        {showEstoqueToggle && !editId && (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setEstoqueForm(e => ({ ...e, enabled: !e.enabled }))}
              className="flex items-center gap-2 w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition-colors"
              style={{
                borderColor: estoqueForm.enabled ? cor : 'var(--color-neutral-200)',
                background:  estoqueForm.enabled ? `color-mix(in srgb, ${cor} 7%, transparent)` : 'transparent',
                color:       estoqueForm.enabled ? cor : 'var(--color-text-secondary)',
              }}
            >
              <PackagePlus size={15} />
              Adicionar ao estoque?
              <span
                className="ml-auto w-9 h-5 rounded-full flex items-center transition-colors flex-shrink-0"
                style={{ background: estoqueForm.enabled ? cor : 'var(--color-neutral-200)' }}
              >
                <span
                  className="w-4 h-4 bg-white rounded-full shadow transition-transform mx-0.5"
                  style={{ transform: estoqueForm.enabled ? 'translateX(16px)' : 'translateX(0)' }}
                />
              </span>
            </button>

            <AnimatePresence>
              {estoqueForm.enabled && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 p-3 rounded-xl space-y-3" style={{ background: `color-mix(in srgb, ${cor} 3%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 13%, transparent)` }}>
                    <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: cor }}>
                      Dados do Estoque
                    </p>

                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Nome do insumo</label>
                      <input
                        type="text"
                        placeholder="Ex: Fertilizante NPK"
                        value={estoqueForm.nomeInsumo}
                        onChange={e => setEstoqueForm(f => ({ ...f, nomeInsumo: e.target.value }))}
                        className="w-full rounded-xl border px-3 py-2.5 text-[13px] focus:outline-none focus:ring-2"
                        style={{ background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor }}
                      />
                      <p className="text-[10px] text-muted-foreground mt-0.5">Se já existir no estoque com esse nome, a entrada será adicionada ao mesmo item.</p>
                    </div>

                    <p className="text-[10.5px] text-muted-foreground">
                      Estoque mínimo: 25% do que entrar (ajustável na tela Estoque).
                    </p>

                    {/* Preço unitário AUTOMÁTICO = valor pago ÷ quantidade */}
                    {(() => {
                      const qtd = parseFloat(form.quantidade) || 0;
                      const val = parseFloat(form.valor) || 0;
                      const precoUnit = (qtd > 0 && val > 0) ? val / qtd : null;
                      return (
                        <div className="flex items-center justify-between rounded-xl px-3 py-2"
                          style={{ background: `color-mix(in srgb, ${cor} 6%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 15%, transparent)` }}>
                          <span className="text-[11px] font-semibold" style={{ color: cor }}>Preço unitário (automático)</span>
                          <span className="text-[13px] font-bold" style={{ color: cor }}>
                            {precoUnit !== null
                              ? `${fmtBRL(precoUnit)} / ${form.unidade || 'un'}`
                              : '—'}
                          </span>
                        </div>
                      );
                    })()}

                    <p className="text-[10px] text-muted-foreground">
                      {form.quantidade || '0'} {form.unidade || 'un'} serão registrados como entrada no estoque. O preço unitário é calculado do valor pago ({fmtBRL(parseFloat(form.valor) || 0)}) ÷ quantidade.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {editId ? (
          <div className="flex gap-2">
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={handleSave}
              disabled={saving || !form.data || !form.valor || parseFloat(form.valor) <= 0}
              className="flex-1 py-3 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity"
              style={{ background: cor }}
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              Salvar alterações
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={cancelEdit}
              disabled={saving}
              className="px-4 py-3 rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
              style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}
            >
              <X size={15} /> Cancelar
            </motion.button>
          </div>
        ) : (
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleAdd}
            disabled={saving || !form.data || !form.valor || parseFloat(form.valor) <= 0}
            className="w-full py-3 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity"
            style={{ background: cor }}
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            Registrar Despesa
          </motion.button>
        )}
      </div>

      {/* List */}
      <p className="section-label mb-3">Registros</p>
      {!loading && registros.length > 0 && (
        <div className="mb-3">
          <SearchField aria-label="Localizar despesa" clearLabel="Limpar busca" shape="rounded"
            placeholder="Localizar por nome, descrição, fornecedor…" value={busca} onChange={setBusca} />
          {busca.trim() && (
            <p className="text-[11px] text-muted-foreground mt-1.5 px-1">
              {grupos.length === 0 ? 'Nada encontrado' : `${grupos.length} ${grupos.length === 1 ? 'resultado' : 'resultados'}`} para “{busca.trim()}”
            </p>
          )}
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-muted-foreground" />
        </div>
      ) : registros.length === 0 || grupos.length === 0 ? (
        <div className="text-center py-12">
          <Receipt size={32} className="mx-auto mb-3 text-muted-foreground opacity-30" />
          <p className="text-[13px] text-muted-foreground">
            {registros.length === 0 ? 'Nenhuma despesa registrada ainda' : 'Nenhuma despesa com esse nome ou descrição'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {grupos.map(g => (g.notaId ? (
            <NotaCompraCard key={g.chave} grupo={g} rateios={rateios} anexos={anexos} membros={todosMembros}
              parcelas={parcelas} cor={cor} canDelete={canDelete} editId={editId} onEditar={startEdit} onExcluir={handleDelete} onMudou={fetchRegistros} />
          ) : [g.itens[0]].map(r => (
            <motion.div
              key={r.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="card p-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}
                    >
                      {formatDatePtBR(r.data)}
                    </span>
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}
                    >
                      {r.categoria}
                    </span>
                    {r.subcategoria && (
                      <span className="text-[10px] text-muted-foreground">{r.subcategoria}</span>
                    )}
                    {r.despesa_origem_id && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                        style={{ background: 'var(--color-blue-50)', color: 'var(--color-blue-800)' }}>
                        <Home size={10} /> Parte da compra da propriedade
                      </span>
                    )}
                  </div>
                  {r.produto && (
                    <p className="text-[13px] font-bold text-foreground mb-0.5">{r.produto}</p>
                  )}
                  {r.descricao && (
                    <p className="text-[12px] text-muted-foreground mb-0.5">{r.descricao}</p>
                  )}
                  {r.prestador && (
                    <p className="text-[11px] text-muted-foreground mb-0.5">👤 {r.prestador}</p>
                  )}
                  {nomePagador(r) && (
                    <p className="text-[11px] font-semibold mb-0.5">💳 Pagou: {nomePagador(r)}</p>
                  )}
                  <div className="flex items-baseline gap-3">
                    <p className="text-[14px] font-bold" style={{ color: cor }}>{fmtBRL(r.valor)}</p>
                    {r.quantidade != null && (
                      <p className="text-[11px] text-muted-foreground">
                        {fmtNumber(r.quantidade)} {r.unidade}
                      </p>
                    )}
                  </div>
                </div>
                {canDelete && (
                  confirmDeleteId === r.id ? (
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => handleDelete(r.id)}
                        className="text-[11px] font-bold px-2 py-1 rounded-lg bg-red-100 text-red-600"
                      >
                        Confirmar
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[11px] font-bold px-2 py-1 rounded-lg bg-neutral-100 text-neutral-500"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center flex-shrink-0">
                      <motion.button
                        whileTap={{ scale: 0.85 }}
                        onClick={() => startEdit(r)}
                        aria-label="Editar despesa"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-blue-500 transition-colors"
                        style={editId === r.id ? { color: cor } : undefined}
                      >
                        <Pencil size={14} />
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.85 }}
                        onClick={() => setConfirmDeleteId(r.id)}
                        aria-label="Excluir despesa"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={14} />
                      </motion.button>
                    </div>
                  )
                )}
              </div>
              {/* Compra a prazo: parcelas (ou o botão Parcelar) */}
              <ParcelamentoInfo despesas={[r]} parcelasPorDespesa={parcelas} temSocios={(rateios[r.id] || []).length > 0}
                cor={cor} podeEditar={!!canDelete} onMudou={fetchRegistros} />
              {/* Divisão entre os sócios e comprovantes — largura toda do cartão */}
              <DespesaExtras despesa={r} rateio={rateios[r.id]} anexos={anexos[r.id]} membros={membros} cor={cor} onMudou={fetchRegistros} />
            </motion.div>
          ))[0]))}
        </div>
      )}
    </div>
  );
}

export default TabDespesas;
