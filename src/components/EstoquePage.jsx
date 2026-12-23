/**
 * EstoquePage — a prateleira: cada produto é um saco, frasco ou caixote que
 * esvazia com o uso; o que acabou vem primeiro. Tocar abre o produto
 * (Usei · Comprei · contagem · histórico).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { deleteInsumo, loadEstoque } from '../hooks/useGestao';
import { useAnotar } from '../context/AnotarContext';
import { useFarm } from '../context/FarmContext';
import { useToast } from '../context/ToastContext';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import { can, FARM_ACTIONS } from '../lib/permissions';
import { arrumarPrateleira, resumoPrateleira, situacaoDe, textoSaldo } from '../lib/prateleira';
import ListaComprasCard from './ListaComprasCard';
import ProdutoForm from './estoque/ProdutoForm';
import ProdutoJanela from './estoque/ProdutoJanela';
import Recipiente from './estoque/Recipiente';
import Pressable from './movimento/Pressable';
import ListaEscalonada, { ListaItem } from './movimento/ListaEscalonada';

const BRAND = 'var(--color-accent-700)';
const COR_SALDO = { acabou: 'var(--color-red-700)', acabando: 'var(--color-amber-700)', tem: 'var(--color-neutral-600)' };
const BUSCA_A_PARTIR = 9; // com poucos produtos a busca só ocupa espaço
const fmtBRL = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export default function EstoquePage({ propriedadeId = null, onBack }) {
  const { getUserRole } = useFarm();
  const { versao } = useAnotar();
  const toast = useToast();
  const papel = getUserRole(propriedadeId);
  const podeExcluir = can(papel, FARM_ACTIONS.DELETE_ANY);
  const podeEditar  = can(papel, FARM_ACTIONS.EDIT_ESTOQUE); // técnico só registra uso

  const [insumos, setInsumos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca]     = useState('');
  const [abertoId, setAbertoId] = useState(null);
  const [form, setForm]       = useState(null); // null | { insumo } (sem insumo = novo)

  const reload = useCallback(() => loadEstoque(propriedadeId).then(setInsumos), [propriedadeId]);
  useEffect(() => { reload().finally(() => setLoading(false)); }, [reload, versao]);
  // Mudança feita por outra pessoa ou aparelho aparece na hora
  useRealtimeSync('estoque_insumos', reload, { column: 'propriedade_id', value: propriedadeId });
  useRealtimeSync('estoque_movimentos', reload);

  const produtos = useMemo(() => arrumarPrateleira(insumos, busca), [insumos, busca]);
  const aberto = insumos.find(i => i.id === abertoId) || null;
  const valor = insumos.reduce((s, i) => s + Math.max(0, Number(i.quantidade) || 0) * (Number(i.preco_unitario) || 0), 0);

  const excluir = async (insumo) => {
    if (!(await deleteInsumo(insumo.id))) { toast.error('Não foi possível excluir o produto.'); return; }
    setAbertoId(null);
    setInsumos(prev => prev.filter(i => i.id !== insumo.id));
    toast.success('Produto excluído.');
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-5 pb-5" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-2">
          {onBack && (
            <Pressable onClick={onBack} aria-label="Voltar" className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
              <ArrowLeft size={21} aria-hidden="true" />
            </Pressable>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-white text-[21px] font-bold leading-tight">Estoque</h1>
            <p className="text-white/65 text-[13px]">
              {loading ? 'Carregando…' : !insumos.length ? 'Seus adubos, defensivos e mudas' : [resumoPrateleira(insumos), valor > 0 ? `vale ${fmtBRL(valor)}` : null].filter(Boolean).join(' · ')}
            </p>
          </div>
          {podeEditar && insumos.length > 0 && (
            <Pressable onClick={() => setForm({})} className="h-11 px-3 flex items-center gap-1.5 rounded-full text-[13.5px] font-bold flex-shrink-0"
              style={{ background: 'var(--color-accent-50)', color: BRAND }}>
              <Plus size={16} aria-hidden="true" /> Novo
            </Pressable>
          )}
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        {!loading && insumos.length >= BUSCA_A_PARTIR && (
          <label className="card flex items-center gap-2.5 px-3.5 h-12 mb-3">
            <Search size={17} className="text-muted-foreground flex-shrink-0" aria-hidden="true" />
            <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Procurar produto" aria-label="Procurar produto"
              className="flex-1 min-w-0 border-0 bg-transparent text-[15px] outline-none" />
          </label>
        )}

        {loading ? (
          <div className="card h-[260px] animate-pulse" role="status" aria-label="Carregando" />
        ) : !insumos.length ? (
          <div className="card p-6 text-center">
            <p className="text-[30px] mb-1" aria-hidden="true">📦</p>
            <p className="text-[16px] font-bold text-foreground">A prateleira está vazia</p>
            <p className="text-[13px] text-muted-foreground mt-1">
              O que você comprar pelo Anotar aparece aqui sozinho, e o que usar vai saindo.
            </p>
            {podeEditar && (
              <Pressable tecla tamanho="grande" onClick={() => setForm({})} className="mt-4 px-6 rounded-2xl text-[14px] font-bold text-white" style={{ background: BRAND }}>
                <Plus size={16} className="inline mr-1" aria-hidden="true" /> Colocar um produto
              </Pressable>
            )}
          </div>
        ) : !produtos.length ? (
          <p className="text-[14px] text-muted-foreground text-center py-10">Nenhum produto com “{busca}”.</p>
        ) : (
          <ListaEscalonada className="grid grid-cols-2 sm:grid-cols-3 mb-4">
            {produtos.map((p, i) => (
              <ListaItem key={p.id} indice={i} className="flex">
                <Pressable onClick={() => setAbertoId(p.id)} className="flex-1 min-w-0 flex flex-col items-center pt-3 pb-4 text-center">
                  <Recipiente insumo={p} />
                  <span className="prateleira block self-stretch" aria-hidden="true" />
                  <span className="block w-full px-2 mt-2 text-[14px] font-bold text-foreground leading-snug line-clamp-2">{p.nome}</span>
                  <span className="block w-full px-1 text-[12.5px] font-semibold leading-snug" style={{ color: COR_SALDO[situacaoDe(p)] }}>{textoSaldo(p)}</span>
                </Pressable>
              </ListaItem>
            ))}
          </ListaEscalonada>
        )}

        {!loading && <ListaComprasCard propriedadeId={propriedadeId} insumos={insumos} />}
      </div>

      <ProdutoJanela insumo={form ? null : aberto} onFechar={() => setAbertoId(null)} onMudou={reload}
        onEditar={(insumo) => setForm({ insumo })} onExcluir={excluir} podeEditar={podeEditar} podeExcluir={podeExcluir} />
      {form && (
        <ProdutoForm existingInsumo={form.insumo || null} propriedadeId={propriedadeId} onClose={() => setForm(null)} onSaved={reload} />
      )}
    </div>
  );
}
