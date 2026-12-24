/**
 * AnotarSheet.jsx — a ação principal do app, aberta de qualquer tela.
 *
 * Uma pergunta por vez (Campo vivo, etapa 3): 1) o que fez — ou "Igual à última
 * vez", que preenche tudo com a data de hoje; 2) onde; 3) quanto e quando. O passo
 * "onde" é pulado quando o lote já é conhecido; editar abre o formulário inteiro.
 * Os passos ficam em components/anotar/. Três modos:
 *  - Atividade: adubação, defensivo, poda… (feita ou agendada), em vários
 *    lotes de uma vez, com repetição "a cada N dias até…" e produto do estoque
 *    (a baixa — com conversão g→kg, mL→L — é feita pelo banco);
 *  - Colheita: quanto colheu → vira produção do lote automaticamente;
 *  - Compra: despesa + entrada no estoque, reaproveitando o item existente;
 *    vários itens da mesma nota ("+ Outro item") viram uma compra só, com
 *    quem pagou / divisão entre os sócios e o comprovante uma vez para todos.
 * Funciona sem sinal: o que não sobe agora vai para a fila e sobe sozinho.
 * Também edita registros de atividade/colheita (modo `editar`).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVoltar } from '../hooks/useVoltar';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, Loader2, Check, ImagePlus, Repeat, CheckCircle2, CalendarClock, Package, Plus, Pencil, Paperclip, CreditCard, ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { CULTURAS } from '../data/culturas';
import { useToast } from '../context/ToastContext';
import {
  CATEGORIAS_ATIVIDADE, getCategoria, STATUS, dataDoLancamento, hojeLocalISO,
  gerarDatas, qtdNaUnidadeDoEstoque, salvarLancamentos, editarLancamento, loadAtividadesPorLotes,
} from '../hooks/useAtividades';
import { CATEGORIAS_DESPESA, CATS_ESTOQUE, getUnidade } from '../hooks/useDespesas';
import { loadEstoque } from '../hooks/useGestao';
import { loadMembros, registrarNotaCompra } from '../hooks/useRateio';
import { soSocios } from '../lib/rateio';
import RateioEditor from './rateio/RateioEditor';
import CamposParcelamento from './rateio/CamposParcelamento';
import { parcelarCompra } from '../hooks/useParcelamento';
import { lerParcelamento, proximoMes } from '../lib/parcelamento';
import * as safeStorage from '../lib/safeStorage';
import { ultimosParaRepetir } from '../lib/repetirRegistro';
import { DUR, MOLA } from '../lib/movimento';
import Pressable from './movimento/Pressable';
import Recolher from './inicio/Recolher';
import PassoOque from './anotar/PassoOque';
import PassoOnde from './anotar/PassoOnde';
import { recipienteDe, mudaSugerida } from '../lib/prateleira';
import IconeCultura from './IconeCultura';

const BRAND = 'var(--color-accent-700)';
const UNIDADES_DOSE    = ['g', 'kg', 'mL', 'L', 'un'];
const UNIDADES_COLHEITA = ['kg', 'cx', 'un', 't'];
const UNIDADES_COMPRA  = ['kg', 'g', 'L', 'mL', 'un', 'sc', 't'];
const LS_ULTIMOS = 'anotar_ultimos_lotes';

const LBL = 'text-[12px] font-bold text-muted-foreground block mb-1.5';
const INP = 'w-full rounded-xl border px-3 py-2.5 text-[14px] focus:outline-none focus:ring-2';
const INP_STYLE = { background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': BRAND };
const CHIP = 'min-h-[40px] flex items-center gap-1.5 px-3.5 rounded-full text-[13px] font-bold text-foreground';
const CHIP_STYLE = { background: 'var(--color-accent-50)', border: '1px solid var(--color-accent-200)' };
const rotuloCat = (c) => c.label.replace(/ \/.*$/, '').replace(' (solo)', '');
const CAIXA = { background: 'var(--color-neutral-100)', border: '1px solid var(--color-neutral-200)' };

const ontemISO = () => {
  const d = new Date(); d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const fmtBRL = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const RATEIO_VAZIO = { linhas: [], pagadorId: '' };
// Campos de UM item da compra (o resto do formulário é comum à nota toda)
const CAMPOS_ITEM = ['catDespesa', 'subcatDespesa', 'produto', 'insumoId', 'quantidade', 'unidade', 'valor', 'entradaEstoque'];

const formVazio = () => ({
  agendado: false,
  data: hojeLocalISO(),
  categoria: 'adubacao_solo',
  etapa: '',
  produto: '',
  insumoId: '',
  quantidade: '',
  unidade: 'g',
  observacao: '',
  // compra
  catDespesa: 'Insumos Agrícolas',
  subcatDespesa: '',
  valor: '',
  entradaEstoque: true,
});

export default function AnotarSheet({
  open, onClose, lotes: todosLotes = [], loteInicialId = null, editar = null,
  agendadoInicial = false, dataInicial = null, preenchido = null, compra = false, perguntarOque = false, loteSugerido, aberturaId = 0, onSaved,
}) {
  const toast = useToast();
  const fileRef = useRef(null);
  const editando = !!editar;
  // Para anotar, só lotes ativos; para editar, qualquer um (inclusive concluído).
  const lotes = useMemo(
    () => (editar ? todosLotes : todosLotes.filter(l => !l.status || l.status === 'ativo')),
    [todosLotes, editar],
  );

  const [modo, setModo]       = useState('atividade');
  const [selIds, setSelIds]   = useState([]);
  const [form, setForm]       = useState(formVazio());
  const [repetir, setRepetir] = useState({ ativo: false, intervaloDias: 7, ate: '' });
  const [arquivos, setArquivos] = useState([]);
  const [estoque, setEstoque] = useState([]);
  const [saving, setSaving]   = useState(false);
  // Compra: itens já adicionados à nota (o item em edição fica no `form`),
  // sócios do lote, divisão/quem pagou e comprovantes da nota.
  const [itens, setItens]       = useState([]);
  const [membrosDe, setMembrosDe] = useState({ lote: null, lista: [] });
  const [rateioDe, setRateioDe]   = useState({ lote: null, ...RATEIO_VAZIO });
  const [comprovantes, setComprovantes] = useState([]);
  // Compra a prazo (cartão/boleto): total com juros, nº de parcelas, 1º vencimento
  const [prazo, setPrazo] = useState({ ativo: false, total: '', n: '12', primeiro: '' });
  const compRef = useRef(null);
  const reduzir = useReducedMotion();
  // Passos: 'oque' → 'onde' → 'detalhes' (editar fica só no último, completo)
  const [passo, setPasso]   = useState('oque');
  const [direcao, setDirecao] = useState(1);
  const [maisDetalhes, setMaisDetalhes] = useState(false);
  const [historico, setHistorico] = useState([]); // para "Igual à última vez"

  // ── Ao abrir: prepara o formulário ─────────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    setArquivos([]);
    setItens([]);
    setRateioDe({ lote: null, ...RATEIO_VAZIO });
    setComprovantes([]);
    setPrazo({ ativo: false, total: '', n: '12', primeiro: proximoMes(hojeLocalISO()) });
    setRepetir({ ativo: false, intervaloDias: 7, ate: '' });
    setDirecao(1);
    setMaisDetalhes(!!editar || !!preenchido?.etapa || !!preenchido?.observacao);
    // Etapa do guia já vem com "o que": falta só o lote (se não veio) e conferir
    setPasso(editar || (preenchido && loteInicialId) ? 'detalhes' : perguntarOque ? 'oque'
      : preenchido ? (lotes.length === 1 && !compra ? 'detalhes' : 'onde') : 'oque');
    if (editar) {
      setModo(editar.categoria === 'colheita' ? 'colheita' : 'atividade');
      setSelIds([editar.plantio_id]);
      setForm({
        ...formVazio(),
        agendado: editar.status === STATUS.AGENDADO,
        data: dataDoLancamento(editar) || hojeLocalISO(),
        categoria: editar.categoria || 'outros',
        etapa: editar.etapa || '',
        produto: editar.produto || '',
        insumoId: editar.insumo_id || '',
        mudaId: editar.insumo_id || '',
        quantidade: editar.quantidade != null ? String(editar.quantidade) : '',
        unidade: editar.unidade || (editar.categoria === 'colheita' ? 'kg' : 'g'),
        observacao: editar.observacao || '',
      });
      return;
    }
    setModo(compra ? 'compra' : preenchido?.categoria === 'colheita' ? 'colheita' : 'atividade');
    setForm({
      ...formVazio(),
      agendado: !!agendadoInicial,
      ...(dataInicial ? { data: dataInicial } : {}),
      ...(preenchido || {}),
      ...(preenchido?.categoria === 'colheita' ? { unidade: 'kg' } : {}),
    });
    if (loteInicialId) { setSelIds([loteInicialId]); return; }
    // "Usei" do Estoque manda o lote do último uso do produto ('' = nenhum marcado)
    const ultimos = loteSugerido !== undefined ? [loteSugerido] : safeStorage.getJSON(LS_ULTIMOS, []) || [];
    const validos = ultimos.filter(id => lotes.some(l => l.id === id));
    setSelIds(compra ? [] : validos.length ? validos : (lotes.length === 1 ? [lotes[0].id] : []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, aberturaId]);

  // Estoque do usuário (todas as propriedades; filtrado pelos lotes escolhidos)
  useEffect(() => {
    if (!open) return;
    let cancel = false;
    loadEstoque(null).then(r => { if (!cancel) setEstoque(r || []); }).catch(() => {});
    return () => { cancel = true; };
  }, [open]);

  // Últimos registros (sem rede: a lista simplesmente não aparece)
  useEffect(() => {
    if (!open || editar) return undefined;
    let cancel = false;
    const ids = loteInicialId ? [loteInicialId] : lotes.map(l => l.id);
    loadAtividadesPorLotes(ids).then(r => { if (!cancel) setHistorico(r || []); }).catch(() => {});
    return () => { cancel = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, aberturaId]);
  const lotePorId = useMemo(() => Object.fromEntries(todosLotes.map(l => [l.id, l])), [todosLotes]);
  const repetiveis = useMemo(
    () => ultimosParaRepetir(historico.filter(a => (loteInicialId ? a.plantio_id === loteInicialId : lotes.some(l => l.id === a.plantio_id)))),
    [historico, lotes, loteInicialId],
  );

  const set = (patch) => setForm(f => ({ ...f, ...patch }));
  const hoje = hojeLocalISO();
  const ehCompra = modo === 'compra';
  const ehColheita = modo === 'colheita';

  // Compra é de UM lote (ou da propriedade, sem lote)
  const trocarModo = (m) => {
    if (m === modo) return;
    setModo(m);
    if (m === 'colheita') set({ unidade: 'kg', insumoId: '', produto: '' });
    if (m === 'atividade') set({ unidade: 'g', categoria: form.categoria === 'colheita' ? 'adubacao_solo' : form.categoria });
    if (m === 'compra') {
      set({ unidade: 'kg', agendado: false, insumoId: '' });
      setSelIds(s => s.slice(0, 1));
      setRepetir(r => ({ ...r, ativo: false }));
    }
  };

  const lotesSel = useMemo(() => lotes.filter(l => selIds.includes(l.id)), [lotes, selIds]);
  const loteCompraId = ehCompra ? (lotesSel[0]?.id || null) : null;

  // Sócios do lote da compra (para "quem pagou" e a divisão). A divisão é do
  // lote em que foi feita: trocou de lote, começa de novo.
  useEffect(() => {
    if (!open || !loteCompraId) return undefined;
    let cancel = false;
    loadMembros(loteCompraId)
      .then(ms => { if (!cancel) setMembrosDe({ lote: loteCompraId, lista: soSocios(ms) }); })
      .catch(() => {});
    return () => { cancel = true; };
  }, [open, loteCompraId]);
  const membros = loteCompraId && membrosDe.lote === loteCompraId ? membrosDe.lista : [];
  const rateio = rateioDe.lote === loteCompraId ? { linhas: rateioDe.linhas, pagadorId: rateioDe.pagadorId } : RATEIO_VAZIO;
  const setRateio = (v) => setRateioDe({ lote: loteCompraId, ...v });
  // Propriedade da compra: a do lote escolhido ou, sem lote, a única existente.
  const propsDosLotes = [...new Set(lotes.map(l => l.propriedade_id).filter(Boolean))];
  const propriedadeCompra = lotesSel[0]?.propriedade_id || (propsDosLotes.length === 1 ? propsDosLotes[0] : null);
  const propsSel = new Set((ehCompra ? [propriedadeCompra] : lotesSel.map(l => l.propriedade_id)).filter(Boolean));
  const estoqueVisivel = estoque.filter(i => !i.propriedade_id || propsSel.size === 0 || propsSel.has(i.propriedade_id));

  const cat = getCategoria(ehColheita ? 'colheita' : form.categoria);
  // Plantio: a quantidade é de MUDAS levadas ao campo (transplante). O banco soma
  // os transplantes feitos e atualiza o total de plantas do lote.
  const ehTransplante = !ehColheita && !ehCompra && form.categoria === 'plantio';
  // Atividade: mostra produto/quantidade se a categoria usa insumo OU já há algo
  // preenchido (registros antigos) — nada fica escondido.
  const mostraProduto = !ehColheita && !ehTransplante && (cat.usaInsumo || !!form.produto || !!form.quantidade);
  // Mudas do estoque: sugere as da cultura do lote até a pessoa escolher (`mudaId`)
  const mudas = estoqueVisivel.filter(i => recipienteDe(i.unidade) === 'caixote');
  const culturasSel = [...new Set(lotesSel.map(l => l.cultura_id))];
  const mudaId = form.mudaId ?? (form.insumoId
    || mudaSugerida(mudas, culturasSel.length === 1 ? CULTURAS[culturasSel[0]]?.nome : '')?.id || '');
  const insumoId = ehTransplante ? mudaId : form.insumoId;
  const unidadeQtd = ehTransplante ? 'mudas' : form.unidade;
  const insumo = estoque.find(i => String(i.id) === String(insumoId)) || null;

  const datas = useMemo(() => (
    editando || ehCompra || !repetir.ativo
      ? [form.data]
      : gerarDatas(form.data, { intervaloDias: repetir.intervaloDias, ate: repetir.ate })
  ), [editando, ehCompra, repetir, form.data]);

  // Prévia do efeito no estoque
  const qtdNoEstoque = insumo && form.quantidade
    ? qtdNaUnidadeDoEstoque(form.quantidade, unidadeQtd, insumo.unidade)
    : null;
  const incompativel = !!(insumo && form.quantidade && qtdNoEstoque == null);
  const realizadas = form.agendado ? 0 : datas.filter(d => d <= hoje).length;
  const baixaTotal = qtdNoEstoque != null ? qtdNoEstoque * realizadas * Math.max(1, lotesSel.length) : 0;
  const precoUnit = ehCompra && parseFloat(form.valor) > 0 && parseFloat(form.quantidade) > 0
    ? parseFloat(form.valor) / parseFloat(form.quantidade) : null;

  const toggleLote = (id) => {
    if (editando) return;
    if (ehCompra) { setSelIds(s => (s[0] === id ? [] : [id])); return; }
    setSelIds(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  };
  const escolherInsumo = (id) => {
    const ins = estoque.find(i => String(i.id) === String(id));
    // Numa aplicação a dose costuma ser em g/mL; numa compra, na unidade do item.
    const unidade = !ins ? form.unidade
      : ehCompra ? ins.unidade
      : ({ kg: 'g', l: 'mL' }[String(ins.unidade).toLowerCase()] || ins.unidade);
    set({ insumoId: id, produto: ins ? ins.nome : form.produto, unidade });
  };

  // ── Passos ─────────────────────────────────────────────────────────────────
  // Lote já conhecido: pula o "onde" (na compra, um lote só ainda pode ser despesa geral)
  const pulaOnde = !!loteInicialId || (lotes.length === 1 && !ehCompra);
  const irPara = (p, dir = 1) => { setDirecao(dir); setPasso(p); };
  const voltar = () => irPara(passo === 'detalhes' && !pulaOnde ? 'onde' : 'oque', -1);
  // Botão voltar do celular: um passo por vez; no primeiro, fecha.
  const naPrimeira = editando || passo === 'oque';
  useVoltar(open, () => { if (saving) return; if (naPrimeira) onClose?.(); else voltar(); },
    { niveis: naPrimeira ? 1 : passo === 'detalhes' && !pulaOnde ? 3 : 2 });
  const escolherOque = (valor) => {
    const novoModo = valor === 'colheita' || valor === 'compra' ? valor : 'atividade';
    const mudou = novoModo !== modo || (novoModo === 'atividade' && valor !== form.categoria);
    trocarModo(novoModo);
    // "Usei" do Estoque: o produto escolhido lá continua
    const manter = perguntarOque && novoModo === 'atividade';
    if (mudou && !manter) set({ etapa: '', produto: '', insumoId: '', quantidade: '', mudaId: undefined });
    if (novoModo === 'atividade') set({ categoria: valor });
    irPara(loteInicialId || (lotes.length === 1 && novoModo !== 'compra') ? 'detalhes' : 'onde');
  };
  const escolherOnde = (id) => {
    if (!ehCompra) { toggleLote(id); return; }
    setSelIds(id ? [id] : []);
    irPara('detalhes');
  };
  const repetirRegistro = (r) => {
    const p = r.preencher;
    const existe = !estoque.length || estoque.some(i => String(i.id) === String(p.insumoId));
    setModo(p.categoria === 'colheita' ? 'colheita' : 'atividade');
    set({ ...p, insumoId: existe ? p.insumoId : '' });
    setSelIds(loteInicialId ? [loteInicialId] : r.plantioIds);
    irPara('detalhes');
  };

  const avisarResultado = ({ criados, falhas, offline, fotosPendentes }, agendado) => {
    const msg = criados === 1 ? (agendado ? 'Agendado!' : 'Anotado!') : `${criados} registros salvos!`;
    if (falhas) toast.warning(`${msg} (${falhas} não foram salvos — tente de novo)`);
    else toast.success(msg);
    if (offline) toast.info('Sem sinal: ficou salvo no aparelho e sobe sozinho quando a conexão voltar.');
    if (fotosPendentes) toast.warning(`${fotosPendentes} foto(s) não subiram${offline ? ' (sem sinal)' : ''}. Adicione depois em Editar.`);
  };

  // ── Itens da compra (mesma nota) ───────────────────────────────────────────
  const itemDoForm = () => Object.fromEntries(CAMPOS_ITEM.map(k => [k, form[k]]));
  const itemVazio = !form.produto.trim() && !form.insumoId && !form.valor;
  const nomeItem = (it) => (it.insumoId ? (estoque.find(i => String(i.id) === String(it.insumoId))?.nome || it.produto) : it.produto) || it.subcatDespesa || it.catDespesa;
  /** Mensagem do que falta no item atual (null = ok). */
  const faltaNoItem = () => {
    if (!form.produto.trim() && !form.insumoId) return 'Informe o produto comprado.';
    if (!(parseFloat(form.valor) > 0)) return 'Informe o valor pago.';
    if (incompativel) return `${form.unidade} não converte para ${insumo?.unidade}: escolha uma unidade compatível.`;
    return null;
  };
  const limparItem = () => set({ produto: '', insumoId: '', quantidade: '', valor: '', subcatDespesa: '', entradaEstoque: true });
  const adicionarItem = () => {
    const falta = faltaNoItem();
    if (falta) { toast.error(falta); return; }
    setItens(xs => [...xs, itemDoForm()]);
    limparItem();
  };
  const editarItem = (i) => {
    if (!itemVazio) {
      const falta = faltaNoItem();
      if (falta) { toast.error(`Termine o item em edição: ${falta.toLowerCase()}`); return; }
    }
    setItens(xs => {
      const resto = xs.filter((_, k) => k !== i);
      return itemVazio ? resto : [...resto, itemDoForm()];
    });
    set(itens[i]);
  };
  const removerItem = (i) => setItens(xs => xs.filter((_, k) => k !== i));
  // O item em edição entra na nota se estiver preenchido (vazio + outros itens = ignorado)
  const itensDaNota = itemVazio && itens.length ? itens : [...itens, itemDoForm()];
  const totalNota = itensDaNota.reduce((s, it) => s + (parseFloat(it.valor) || 0), 0);
  // total vazio = sem juros (o total da compra)
  const prazoLido = prazo.ativo ? lerParcelamento({ ...prazo, total: prazo.total || String(totalNota) }) : null;

  const salvarCompra = async () => {
    if (!(itemVazio && itens.length)) {
      const falta = faltaNoItem();
      if (falta) { toast.error(falta); return false; }
    }
    if (!propriedadeCompra) { toast.error('Escolha o lote da compra.'); return false; }
    if (prazo.ativo && !prazoLido) { toast.error('Confira o parcelamento: total, nº de parcelas e 1º vencimento.'); return false; }
    const r = await registrarNotaCompra({
      plantioId: loteCompraId,
      propriedadeId: propriedadeCompra,
      data: form.data,
      observacao: form.observacao,
      estoque: estoqueVisivel,
      rateio: membros.length ? rateio : null,
      arquivos: comprovantes,
      itens: itensDaNota.map(it => ({
        categoria: it.catDespesa,
        subcategoria: it.subcatDespesa,
        produto: String(it.produto || '').trim(),
        quantidade: it.quantidade,
        unidade: it.unidade,
        valor: it.valor,
        entradaEstoque: it.entradaEstoque && CATS_ESTOQUE.includes(it.catDespesa),
        insumoId: it.insumoId || null,
      })),
    });
    const f = r.falhas[0];
    if (!r.ok) {
      toast.error(f?.motivo === 'unidade'
        ? `${f.produto || 'Item'}: a unidade não converte para ${f.unidadeEstoque}, a do estoque.`
        : 'Não foi possível salvar a compra. Tente novamente.');
      return false;
    }
    if (r.falhas.length) toast.warning(`${r.salvos} item(ns) salvos; ${r.falhas.map(x => x.produto || 'item').join(', ')} não. Lance de novo.`);
    else toast.success(r.salvos > 1 ? `Compra com ${r.salvos} itens registrada!` : 'Compra registrada!');
    if (r.offline) {
      toast.info('Sem sinal: ficou salva no aparelho e sobe sozinha quando a conexão voltar.'
        + ((membros.length || comprovantes.length || prazo.ativo) ? ' A divisão, o comprovante e o parcelamento você completa depois em Dinheiro, dentro do lote.' : ''));
    } else {
      if (r.extrasFalharam) toast.warning('Compra salva, mas a divisão ou o comprovante não subiram. Complete em Dinheiro, dentro do lote.');
      // Parcelado: o valor vira o total das parcelas e a parte de cada sócio vence com cada parcela
      if (prazo.ativo && prazoLido && r.despesaIds.length) {
        const ok = await parcelarCompra({ despesaIds: r.despesaIds, total: prazoLido.total, n: prazoLido.n, primeiroVencimento: prazoLido.primeiro });
        if (!ok) toast.warning('Compra salva, mas o parcelamento não. Use “Parcelar” no cartão da compra (Dinheiro, dentro do lote).');
      }
    }
    return true;
  };

  const salvar = async () => {
    if (!ehCompra && !lotesSel.length) { toast.error('Escolha pelo menos um lote.'); return; }
    if (!form.data) { toast.error('Informe a data.'); return; }
    if (!datas.length) { toast.error('Confira a repetição: a data final deve ser depois da inicial.'); return; }
    if (ehColheita && !form.agendado && !(parseFloat(form.quantidade) > 0)) {
      toast.error('Informe quanto colheu.'); return;
    }
    setSaving(true);
    try {
      if (ehCompra) {
        if (!(await salvarCompra())) return;
      } else {
        const payload = {
          ...form,
          categoria: ehColheita ? 'colheita' : form.categoria,
          etapa: (form.etapa.trim() || (ehColheita ? 'Colheita' : ehTransplante ? 'Plantio das mudas' : form.produto.trim()) || cat.label),
          produto: ehColheita ? '' : form.produto.trim(),
          insumoId: ehTransplante ? (form.quantidade ? mudaId : '') : mostraProduto ? form.insumoId : '',
          unidade: form.quantidade ? unidadeQtd : '',
        };
        if (editando) {
          const r = await editarLancamento(editar.id, payload, { arquivos });
          if (!r.ok) { toast.error('Não foi possível salvar. Tente novamente.'); return; }
          toast.success('Registro atualizado!');
          if (r.offline) toast.info('Sem sinal: a alteração sobe quando a conexão voltar.');
          if (r.fotosPendentes) toast.warning(`${r.fotosPendentes} foto(s) não subiram.`);
        } else {
          const r = await salvarLancamentos({ lotes: lotesSel, form: payload, datas, arquivos, hojeISO: hoje });
          if (!r.criados) { toast.error('Não foi possível salvar. Tente novamente.'); return; }
          safeStorage.setJSON(LS_ULTIMOS, selIds);
          avisarResultado(r, payload.agendado);
        }
      }
      onSaved?.();
      onClose?.();
    } catch {
      toast.error('Erro ao salvar. Verifique sua conexão.');
    } finally {
      setSaving(false);
    }
  };

  const nLotes = Math.max(1, lotesSel.length);
  const total = datas.length * nLotes;
  const textoBotao = editando ? 'Salvar alterações'
    : ehCompra ? (itensDaNota.length > 1 ? `Registrar compra · ${itensDaNota.length} itens · ${fmtBRL(totalNota)}` : 'Registrar compra')
    : total > 1
      ? `${form.agendado ? 'Agendar' : 'Registrar'} ${total} (${nLotes} lote${nLotes > 1 ? 's' : ''} × ${datas.length} data${datas.length > 1 ? 's' : ''})`
      : (form.agendado ? 'Agendar' : ehColheita ? 'Registrar colheita' : 'Registrar');

  const nPassos = pulaOnde ? 2 : 3;
  const nPasso = passo === 'oque' ? 1 : passo === 'onde' ? 2 : nPassos;
  const pergunta = editando ? 'Editar registro'
    : passo === 'oque' ? (form.agendado ? 'O que vai fazer?' : 'O que você fez?')
    : passo === 'onde' ? (ehCompra ? 'Para qual lote?' : form.agendado ? 'Em qual lote vai ser?' : 'Em qual lote?')
    : ehCompra ? 'O que comprou?' : form.agendado ? (mostraProduto ? 'Quanto vai usar e quando?' : 'Para quando?')
    : ehColheita ? 'Quanto colheu?' : mostraProduto ? 'Quanto usou e quando?' : 'Quando foi?';

  const subcats = CATEGORIAS_DESPESA.find(c => c.label === form.catDespesa)?.subcategorias || [];
  const unidades = ehColheita ? UNIDADES_COLHEITA : ehCompra ? UNIDADES_COMPRA : UNIDADES_DOSE;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => !saving && onClose?.()}
            className="fixed inset-0 z-[80]" style={{ background: 'rgba(0,0,0,0.4)' }} />
          <motion.div key="sheet"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed left-0 right-0 bottom-0 z-[90] mx-auto flex flex-col rounded-t-3xl bg-white"
            style={{ maxWidth: 640, maxHeight: '94dvh', ...(editando ? {} : { height: 'min(94dvh, 760px)' }) }}
            role="dialog" aria-label={editando ? 'Editar registro' : 'Anotar'}>

            {/* Cabeçalho: voltar, a pergunta do passo e fechar */}
            <div className="px-4 pt-4 pb-3 border-b" style={{ borderColor: 'var(--color-neutral-200)' }}>
              <div className="flex items-center gap-2.5">
                {!editando && passo !== 'oque' && (
                  <button type="button" onClick={voltar} aria-label="Voltar um passo"
                    className="w-11 h-11 -ml-1 rounded-full flex items-center justify-center" style={{ background: 'var(--color-neutral-100)' }}>
                    <ArrowLeft size={19} />
                  </button>
                )}
                <div className="flex-1 min-w-0 pl-1" aria-live="polite">
                  {!editando && <p className="text-[12px] font-semibold text-muted-foreground">Passo {nPasso} de {nPassos}</p>}
                  <h2 className="text-[19px] font-bold text-foreground leading-tight">{pergunta}</h2>
                </div>
                <button type="button" onClick={() => !saving && onClose?.()} aria-label="Fechar"
                  className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: 'var(--color-neutral-100)' }}>
                  <X size={18} />
                </button>
              </div>
              {!editando && (
                <div className="h-1 mt-3 rounded-full overflow-hidden" style={{ background: 'var(--color-neutral-200)' }} aria-hidden="true">
                  <motion.div className="h-full rounded-full origin-left" style={{ background: 'var(--color-accent-500)' }}
                    initial={false} animate={{ scaleX: nPasso / nPassos }} transition={reduzir ? { duration: 0 } : MOLA.entrada} />
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <AnimatePresence mode="wait" initial={false} custom={direcao}>
            <motion.div key={passo} custom={direcao} variants={{
              entra: (d) => ({ opacity: 0, x: reduzir ? 0 : 36 * d }),
              fica: { opacity: 1, x: 0, transition: reduzir ? { duration: DUR.rapida } : MOLA.entrada },
              sai: (d) => ({ opacity: 0, x: reduzir ? 0 : -28 * d, transition: { duration: DUR.rapida } }),
            }} initial="entra" animate="fica" exit="sai"
              className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 pt-4 pb-4" style={{ overscrollBehavior: 'contain' }}>

              {passo === 'oque' && (
                <PassoOque agendado={form.agendado} repetiveis={form.agendado || perguntarOque ? [] : repetiveis} loteFixo={loteInicialId}
                  lotePorId={lotePorId} onEscolher={escolherOque} onRepetir={repetirRegistro} />
              )}
              {passo === 'onde' && (
                <PassoOnde lotes={lotes} selIds={selIds} umSo={ehCompra} permiteSemLote={propsDosLotes.length === 1} onEscolher={escolherOnde} />
              )}

              {passo === 'detalhes' && (<>

              {/* Resumo do que já foi respondido: tocar volta ao passo */}
              <div className="flex flex-wrap gap-2 mb-4">
                {!editando && (
                  <button type="button" onClick={() => irPara('oque', -1)} aria-label={`Trocar o que foi feito: ${ehCompra ? 'Compra' : cat.label}`} className={CHIP} style={CHIP_STYLE}>
                    {ehCompra ? '🛒 Compra' : `${cat.emoji} ${rotuloCat(cat)}`} <Pencil size={12} aria-hidden="true" />
                  </button>
                )}
                {lotesSel.map(l => (
                  <button key={l.id} type="button" disabled={editando} onClick={() => irPara('onde', -1)} aria-label={`Trocar o lote: ${l.nome}`} className={CHIP} style={CHIP_STYLE}>
                    <span className="truncate max-w-[230px]"><IconeCultura id={l.cultura_id} /> {l.nome}</span> {!editando && <Pencil size={12} aria-hidden="true" />}
                  </button>
                ))}
                {ehCompra && !lotesSel.length && (
                  <button type="button" onClick={() => irPara('onde', -1)} aria-label="Escolher um lote" className={CHIP} style={CHIP_STYLE}>
                    🏡 Propriedade toda <Pencil size={12} aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Feito x Agendar (compra é sempre algo já feito) */}
              {!ehCompra && (
                <div className="flex gap-2 mb-4">
                  {[{ v: false, lbl: ehColheita ? 'Já colhi' : 'Já fiz', Icon: CheckCircle2 }, { v: true, lbl: 'Agendar', Icon: CalendarClock }].map(o => (
                    <button key={String(o.v)} type="button" onClick={() => set({ agendado: o.v })}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[13px] font-bold transition-all"
                      style={form.agendado === o.v
                        ? { background: BRAND, color: '#fff' }
                        : { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
                      <o.Icon size={15} /> {o.lbl}
                    </button>
                  ))}
                </div>
              )}

              {/* Data */}
              <label className={LBL}>{form.agendado ? 'Para quando' : 'Quando'}</label>
              <div className="flex gap-2 mb-4">
                {!form.agendado && [['Hoje', hoje], ['Ontem', ontemISO()]].map(([lbl, iso]) => (
                  <button key={lbl} type="button" onClick={() => set({ data: iso })}
                    className="px-3 rounded-xl text-[12.5px] font-bold border"
                    style={form.data === iso
                      ? { background: `color-mix(in srgb, ${BRAND} 8%, transparent)`, borderColor: BRAND, color: BRAND }
                      : { background: 'var(--color-card)', borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)' }}>
                    {lbl}
                  </button>
                ))}
                <input type="date" value={form.data} onChange={e => set({ data: e.target.value })}
                  className={`${INP} font-semibold flex-1`} style={INP_STYLE} />
              </div>

              {/* Atividade: categoria */}
              {editando && modo === 'atividade' && (
                <>
                  <label className={LBL}>O que foi feito</label>
                  <div className="grid grid-cols-3 gap-1.5 mb-4">
                    {CATEGORIAS_ATIVIDADE.filter(c => c.value !== 'colheita').map(c => {
                      const on = form.categoria === c.value;
                      return (
                        <button key={c.value} type="button" onClick={() => set({ categoria: c.value })}
                          className="flex flex-col items-center justify-center gap-0.5 px-1 py-2 rounded-xl border text-center transition-all"
                          style={on
                            ? { background: `color-mix(in srgb, ${BRAND} 7%, transparent)`, borderColor: BRAND }
                            : { background: 'var(--color-card)', borderColor: 'var(--color-neutral-200)' }}>
                          <span className="text-[18px] leading-none">{c.emoji}</span>
                          <span className="text-[10px] font-bold leading-tight" style={{ color: on ? BRAND : 'var(--color-neutral-600)' }}>
                            {rotuloCat(c)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Plantio: quantas mudas foram para o campo */}
              {ehTransplante && (
                <div className="rounded-2xl p-3 mb-4" style={CAIXA}>
                  <label className={LBL}>
                    Mudas plantadas no campo (opcional){lotesSel.length > 1 ? ' — em cada lote' : ''}
                  </label>
                  <div className="flex gap-2 items-center">
                    <input type="number" inputMode="numeric" min="0" step="1" value={form.quantidade} placeholder="0"
                      onChange={e => set({ quantidade: e.target.value })}
                      className="w-28 flex-shrink-0 rounded-xl border px-3 py-2.5 text-[15px] font-bold focus:outline-none focus:ring-2"
                      style={{ ...INP_STYLE, background: 'var(--color-card)' }} />
                    <span className="text-[13px] font-bold" style={{ color: BRAND }}>mudas</span>
                  </div>
                  {mudas.length > 0 && (
                    <>
                      <label className={`${LBL} mt-3`} htmlFor="mudas-estoque">De qual muda do estoque saiu?</label>
                      <select id="mudas-estoque" value={mudaId} onChange={e => set({ mudaId: e.target.value })}
                        className={INP} style={{ ...INP_STYLE, background: 'var(--color-card)' }}>
                        <option value="">— Não usar o estoque —</option>
                        {mudas.map(i => <option key={i.id} value={i.id}>{i.nome} · {fmtQ(i.quantidade)} {i.unidade}</option>)}
                      </select>
                      {insumo && qtdNoEstoque != null && (
                        <p className="text-[12px] mt-2 font-semibold" style={{ color: BRAND }}>
                          {form.agendado ? `A baixa de ${fmtQ(qtdNoEstoque)} mudas acontece ao marcar como feito.`
                            : `Saem ${fmtQ(baixaTotal)} mudas do estoque (tem ${fmtQ(insumo.quantidade)}).`}
                        </p>
                      )}
                    </>
                  )}
                  <p className="text-[11px] mt-2 text-muted-foreground">
                    Preencha quando for transplante/plantio no campo. O total de plantas do lote passa a ser a soma de
                    todos os transplantes anotados, e a estimativa de produção e de faturamento se recalcula.
                    {lotesSel.length === 1 && lotesSel[0].total_plantas ? ` Hoje o lote tem ${fmtQ(lotesSel[0].total_plantas)} plantas.` : ''}
                    {form.agendado ? ' Conta só quando for marcado como feito.' : ''}
                  </p>
                </div>
              )}

              {/* Compra: itens já adicionados nesta nota (compactos) */}
              {ehCompra && itens.length > 0 && (
                <div className="mb-3">
                  <label className={LBL}>Itens desta compra</label>
                  <div className="rounded-2xl divide-y" style={{ ...CAIXA, background: 'var(--color-card)' }}>
                    {itens.map((it, i) => (
                      <motion.div key={i} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-2 pl-3 pr-1 py-1.5" style={{ borderColor: 'var(--color-neutral-200)' }}>
                        <div className="flex-1 min-w-0">
                          <p className="text-[12.5px] font-bold text-foreground truncate">{nomeItem(it)}</p>
                          <p className="text-[10.5px] text-muted-foreground truncate">
                            {[it.subcatDespesa || it.catDespesa, it.quantidade ? `${fmtQ(it.quantidade)} ${it.unidade}` : null].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <span className="text-[12.5px] font-extrabold tabular-nums" style={{ color: BRAND }}>{fmtBRL(parseFloat(it.valor) || 0)}</span>
                        <button type="button" onClick={() => editarItem(i)} aria-label={`Editar ${nomeItem(it)}`}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground"><Pencil size={14} /></button>
                        <button type="button" onClick={() => removerItem(i)} aria-label={`Tirar ${nomeItem(it)} da compra`}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground"><X size={15} /></button>
                      </motion.div>
                    ))}
                  </div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mt-3">
                    {itemVazio ? 'Mais um item (opcional)' : `Item ${itens.length + 1}`}
                  </p>
                </div>
              )}

              {/* Compra: tipo de despesa */}
              {ehCompra && (
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div>
                    <label className={LBL}>Tipo de despesa</label>
                    <select value={form.catDespesa}
                      onChange={e => set({ catDespesa: e.target.value, subcatDespesa: '', unidade: getUnidade(e.target.value, '') })}
                      className={INP} style={INP_STYLE}>
                      {CATEGORIAS_DESPESA.map(c => <option key={c.label} value={c.label}>{c.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={LBL}>Detalhe</label>
                    <select value={form.subcatDespesa}
                      onChange={e => set({ subcatDespesa: e.target.value, ...(form.insumoId ? {} : { unidade: getUnidade(form.catDespesa, e.target.value) }) })}
                      className={INP} style={INP_STYLE}>
                      <option value="">—</option>
                      {subcats.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {/* Produto + quantidade (atividade com insumo, colheita, compra) */}
              {(mostraProduto || ehColheita || ehCompra) && (
                <div className="rounded-2xl p-3 mb-4" style={CAIXA}>
                  {!ehColheita && estoqueVisivel.length > 0 && (!ehCompra || CATS_ESTOQUE.includes(form.catDespesa)) && (
                    <>
                      <label className={LBL}>
                        <Package size={10} className="inline mr-1" />
                        {ehCompra ? 'Item do estoque (ou digite um novo abaixo)' : 'Produto do estoque (dá baixa)'}
                      </label>
                      <select value={form.insumoId} onChange={e => escolherInsumo(e.target.value)}
                        className={`${INP} mb-2.5`} style={{ ...INP_STYLE, background: 'var(--color-card)' }}>
                        <option value="">{ehCompra ? '— Produto novo —' : '— Não usar o estoque —'}</option>
                        {estoqueVisivel.map(i => (
                          <option key={i.id} value={i.id}>{i.nome} · {fmtQ(i.quantidade)} {i.unidade}</option>
                        ))}
                      </select>
                    </>
                  )}
                  {!ehColheita && !form.insumoId && (
                    <>
                      <label className={LBL}>{ehCompra ? 'Produto comprado' : 'Produto'}</label>
                      <input type="text" value={form.produto}
                        placeholder={ehCompra ? 'Ex: Sulfato de amônia 21-00-00' : 'Ex: Sulfato de amônia'}
                        onChange={e => set({ produto: e.target.value })}
                        className={`${INP} mb-2.5`} style={{ ...INP_STYLE, background: 'var(--color-card)' }} />
                    </>
                  )}
                  <label className={LBL}>
                    {ehColheita ? 'Quanto colheu' : ehCompra ? 'Quantidade comprada' : 'Quantidade'}
                    {lotesSel.length > 1 && !ehCompra ? ' (em cada lote)' : ''}
                  </label>
                  <div className="flex gap-2 items-center">
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.quantidade} placeholder="0"
                      onChange={e => set({ quantidade: e.target.value })}
                      className="w-24 flex-shrink-0 rounded-xl border px-3 py-2.5 text-[15px] font-bold focus:outline-none focus:ring-2"
                      style={{ ...INP_STYLE, background: 'var(--color-card)' }} />
                    <div className="flex gap-1 flex-1 min-w-0 flex-wrap">
                      {unidades.map(u => (
                        <button key={u} type="button" onClick={() => set({ unidade: u })}
                          className="px-2.5 py-2 rounded-lg text-[12px] font-bold border"
                          style={form.unidade === u
                            ? { background: BRAND, borderColor: BRAND, color: '#fff' }
                            : { background: 'var(--color-card)', borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)' }}>
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                  {ehColheita && (
                    <p className="text-[11px] mt-2 text-muted-foreground">Entra na produção do lote (botão Colheita) automaticamente.</p>
                  )}
                  {!ehColheita && insumo && form.quantidade && (
                    <p className="text-[11px] mt-2 font-semibold" style={{ color: incompativel ? 'var(--color-orange-700)' : BRAND }}>
                      {incompativel
                        ? `⚠ ${form.unidade} não converte para ${insumo.unidade}: ${ehCompra ? 'escolha uma unidade compatível.' : 'não haverá baixa no estoque.'}`
                        : ehCompra
                          ? `Entrada no estoque: +${fmtQ(qtdNoEstoque)} ${insumo.unidade} (saldo ${fmtQ(insumo.quantidade)} → ${fmtQ(Number(insumo.quantidade) + qtdNoEstoque)}).`
                          : form.agendado
                            ? `A baixa de ${fmtQ(qtdNoEstoque)} ${insumo.unidade} por aplicação acontece ao marcar como feito.`
                            : `Baixa no estoque: ${fmtQ(baixaTotal)} ${insumo.unidade} (saldo ${fmtQ(insumo.quantidade)} ${insumo.unidade}).`}
                    </p>
                  )}

                  {ehCompra && (
                    <>
                      <label className={`${LBL} mt-3`}>Valor pago (R$)</label>
                      <input type="number" inputMode="decimal" min="0" step="0.01" value={form.valor} placeholder="0,00"
                        onChange={e => set({ valor: e.target.value })}
                        className={`${INP} font-bold`} style={{ ...INP_STYLE, background: 'var(--color-card)' }} />
                      {precoUnit != null && (
                        <p className="text-[11px] mt-1.5 font-semibold" style={{ color: BRAND }}>
                          {fmtBRL(precoUnit)} por {form.unidade}
                        </p>
                      )}
                      {CATS_ESTOQUE.includes(form.catDespesa) && (
                        <label className="flex items-center gap-2 mt-3 text-[12.5px] font-semibold text-foreground">
                          <input type="checkbox" checked={form.entradaEstoque}
                            onChange={e => set({ entradaEstoque: e.target.checked })}
                            className="w-4 h-4" style={{ accentColor: BRAND }} />
                          Dar entrada no estoque {form.insumoId ? '' : '(cria o item se não existir)'}
                        </label>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Compra: + outro item da mesma nota, total e quem pagou */}
              {ehCompra && (
                <>
                  <button type="button" onClick={adicionarItem}
                    className="w-full flex items-center justify-center gap-1.5 py-2 -mt-2 mb-4 rounded-xl text-[12px] font-bold border border-dashed"
                    style={{ borderColor: `color-mix(in srgb, ${BRAND} 30%, transparent)`, color: BRAND }}>
                    <Plus size={14} /> Outro item desta compra
                  </button>
                  {itensDaNota.length > 1 && (
                    <p className="flex items-baseline justify-between text-[12.5px] font-bold mb-4 px-1">
                      <span className="text-muted-foreground">Total da compra · {itensDaNota.length} itens</span>
                      <span className="text-[15px] font-extrabold tabular-nums" style={{ color: BRAND }}>{fmtBRL(totalNota)}</span>
                    </p>
                  )}
                  {membros.length > 0 && (
                    <RateioEditor key={loteCompraId} membros={membros} total={totalNota} value={rateio} onChange={setRateio} cor={BRAND} />
                  )}

                  {/* Compra a prazo */}
                  <div className="mb-4">
                    <button type="button" onClick={() => setPrazo(p => ({ ...p, ativo: !p.ativo }))}
                      className="flex items-center gap-2 text-[12.5px] font-bold"
                      style={{ color: prazo.ativo ? BRAND : 'var(--color-neutral-500)' }}>
                      <span className="w-9 h-5 rounded-full relative transition-colors"
                        style={{ background: prazo.ativo ? BRAND : 'var(--color-neutral-300)' }}>
                        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
                          style={{ left: prazo.ativo ? 18 : 2 }} />
                      </span>
                      <CreditCard size={14} /> Pagamento parcelado (cartão, boleto)
                    </button>
                    {prazo.ativo && (
                      <div className="mt-2.5 rounded-2xl p-3" style={CAIXA}>
                        <CamposParcelamento value={prazo} onChange={v => setPrazo({ ...v, ativo: true })} aVista={totalNota} cor={BRAND} />
                        <p className="text-[10.5px] text-muted-foreground mt-2 leading-snug">
                          Deixe o total vazio se não houver juros. Os juros entram no custo
                          {membros.length > 0 ? ' e a parte de cada sócio vence junto com cada parcela.' : '.'}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Secundário: título, repetição e observação */}
              <button type="button" onClick={() => setMaisDetalhes(v => !v)} aria-expanded={maisDetalhes}
                className="w-full min-h-[44px] mb-2 flex items-center gap-2 text-[13.5px] font-bold" style={{ color: BRAND }}>
                {ehCompra ? 'Observação' : 'Mais detalhes'}
                {!maisDetalhes && (
                  <span className="flex-1 min-w-0 truncate text-left text-[12px] font-medium text-muted-foreground">
                    {[!ehCompra && form.etapa, repetir.ativo && 'repetição ligada', form.observacao].filter(Boolean).join(' · ')
                      || (ehCompra ? 'fornecedor, nota…' : 'título, repetir, observação')}
                  </span>
                )}
                <ChevronDown size={16} aria-hidden="true" className={`ml-auto flex-shrink-0 transition-transform duration-300 ${maisDetalhes ? 'rotate-180' : ''}`} />
              </button>
              <Recolher aberto={maisDetalhes}>
              {/* Título (atividade/colheita) */}
              {!ehCompra && (
                <>
                  <label className={LBL}>Título (opcional)</label>
                  <input type="text" value={form.etapa}
                    placeholder={ehColheita ? 'Colheita' : (form.produto || cat.label)}
                    onChange={e => set({ etapa: e.target.value })}
                    className={`${INP} mb-4`} style={INP_STYLE} />
                </>
              )}

              {/* Repetição */}
              {!editando && !ehCompra && (
                <div className="mb-4">
                  <button type="button" onClick={() => setRepetir(r => ({ ...r, ativo: !r.ativo }))}
                    className="flex items-center gap-2 text-[12.5px] font-bold"
                    style={{ color: repetir.ativo ? BRAND : 'var(--color-neutral-500)' }}>
                    <span className="w-9 h-5 rounded-full relative transition-colors"
                      style={{ background: repetir.ativo ? BRAND : 'var(--color-neutral-300)' }}>
                      <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
                        style={{ left: repetir.ativo ? 18 : 2 }} />
                    </span>
                    <Repeat size={14} /> Repetir
                  </button>
                  {repetir.ativo && (
                    <div className="mt-2.5 rounded-2xl p-3" style={CAIXA}>
                      <div className="flex items-center gap-2 text-[13px] font-semibold flex-wrap">
                        <span>A cada</span>
                        <input type="number" min="1" max="90" value={repetir.intervaloDias}
                          onChange={e => setRepetir(r => ({ ...r, intervaloDias: e.target.value }))}
                          className="w-16 rounded-lg border px-2 py-1.5 text-center font-bold" style={{ ...INP_STYLE, background: 'var(--color-card)' }} />
                        <span>dias, até</span>
                        <input type="date" value={repetir.ate} min={form.data}
                          onChange={e => setRepetir(r => ({ ...r, ate: e.target.value }))}
                          className="rounded-lg border px-2 py-1.5 font-bold" style={{ ...INP_STYLE, background: 'var(--color-card)' }} />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-2">
                        {repetir.ate
                          ? `${datas.length} data(s): ${datas.slice(0, 6).map(fmtBR).join(', ')}${datas.length > 6 ? '…' : ''}`
                          : 'Escolha a data final.'}
                        {!form.agendado && datas.some(d => d > hoje) && ' · Datas futuras ficam como agendadas.'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Observação */}
              <label className={LBL}>Observação (opcional)</label>
              <textarea rows={2} value={form.observacao}
                placeholder={ehCompra ? 'Fornecedor, nota fiscal…' : 'Como foi, dose, clima, quem fez…'}
                onChange={e => set({ observacao: e.target.value })}
                className={`${INP} resize-none mb-4`} style={INP_STYLE} />

              </Recolher>

              {/* Comprovante da compra (a nota vale para todos os itens) */}
              {ehCompra && (
                <>
                  <button type="button" onClick={() => compRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[12.5px] font-bold border border-dashed"
                    style={{ background: `color-mix(in srgb, ${BRAND} 3%, transparent)`, borderColor: `color-mix(in srgb, ${BRAND} 33%, transparent)`, color: BRAND }}>
                    <Paperclip size={16} />
                    {comprovantes.length ? `${comprovantes.length} comprovante(s) — trocar` : 'Comprovante / nota fiscal (foto ou PDF)'}
                  </button>
                  <input ref={compRef} type="file" accept="image/*,application/pdf" multiple className="hidden"
                    onChange={e => { setComprovantes([...(e.target.files || [])]); e.target.value = ''; }} />
                </>
              )}

              {/* Fotos (registros do lote) */}
              {!ehCompra && (
                <>
                  <button type="button" onClick={() => fileRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[12.5px] font-bold border border-dashed"
                    style={{ background: `color-mix(in srgb, ${BRAND} 3%, transparent)`, borderColor: `color-mix(in srgb, ${BRAND} 33%, transparent)`, color: BRAND }}>
                    <ImagePlus size={16} />
                    {arquivos.length ? `${arquivos.length} foto(s) — trocar` : editando ? 'Adicionar mais fotos' : 'Adicionar fotos'}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
                    onChange={e => setArquivos([...(e.target.files || [])])} />
                </>
              )}
              </>)}
            </motion.div>
            </AnimatePresence>
            </div>

            {/* Rodapé fixo (no 1º passo e na escolha do lote da compra, tocar já avança) */}
            {(passo === 'detalhes' || (passo === 'onde' && !ehCompra)) && (
            <div className="px-5 pt-3 border-t" style={{ borderColor: 'var(--color-neutral-200)', paddingBottom: 'max(env(safe-area-inset-bottom), 14px)' }}>
              {passo === 'onde' ? (
                <Pressable tecla tamanho="grande" onClick={() => irPara('detalhes')} disabled={!lotesSel.length}
                  className="w-full rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: BRAND }}>
                  {lotesSel.length > 1 ? `Continuar com ${lotesSel.length} lotes` : lotesSel.length ? 'Continuar' : 'Escolha um lote'} <ArrowRight size={18} />
                </Pressable>
              ) : (
                <Pressable tecla tamanho="grande" onClick={salvar}
                  disabled={saving || (!ehCompra && !lotesSel.length) || (ehCompra && incompativel && !(itemVazio && itens.length))}
                  className="w-full rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: BRAND }}>
                  {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                  {textoBotao}
                </Pressable>
              )}
            </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
