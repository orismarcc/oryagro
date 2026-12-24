/** MenuPropriedade — ações raras da propriedade (editar, criar outra, excluir), nos três pontos. */
import React, { useState } from 'react';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';

export default function MenuPropriedade({ aberto, onFechar, nome, nLotes = 0, onEditar, onNova, onExcluir }) {
  const [confirma, setConfirma] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const fechar = () => { if (!excluindo) { setConfirma(false); onFechar(); } };
  const usar = (fn) => () => { fechar(); fn(); };
  const excluir = async () => {
    setExcluindo(true);
    try { await onExcluir(); } finally { setExcluindo(false); }
  };

  const acoes = [
    onEditar && { lbl: 'Editar nome e descrição', Icon: Pencil, fn: usar(onEditar) },
    { lbl: 'Nova propriedade', Icon: Plus, fn: usar(onNova) },
    onExcluir && { lbl: 'Excluir propriedade', Icon: Trash2, fn: () => setConfirma(true), perigo: true },
  ].filter(Boolean);

  return (
    <JanelaBaixo aberta={aberto} onFechar={fechar} titulo={confirma ? 'Excluir esta propriedade?' : 'Opções da propriedade'}>
      {confirma ? (
        <div className="pt-1">
          <p className="text-[14px] text-foreground leading-relaxed">
            <strong>{nome}</strong> será apagada com {nLotes === 1 ? 'o lote dela' : nLotes > 1 ? `os ${nLotes} lotes dela` : 'tudo o que tem nela'}, todos
            os registros, gastos, colheitas, vendas e o estoque. Isso não pode ser desfeito.
          </p>
          <div className="grid grid-cols-2 gap-2.5 mt-5">
            <Pressable tamanho="grande" onClick={() => setConfirma(false)} disabled={excluindo}
              className="rounded-2xl text-[14px] font-bold text-foreground" style={{ background: 'var(--color-neutral-200)' }}>Voltar</Pressable>
            <Pressable tamanho="grande" onClick={excluir} disabled={excluindo}
              className="rounded-2xl text-[14px] font-bold flex items-center justify-center gap-2"
              style={{ background: 'var(--color-red-100)', color: 'var(--color-red-700)' }}>
              {excluindo ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} aria-hidden="true" />} Excluir
            </Pressable>
          </div>
        </div>
      ) : acoes.map(({ lbl, Icon, fn, perigo }) => (
        <Pressable key={lbl} tamanho="grande" onClick={fn}
          className="w-full flex items-center gap-3 px-1 text-left text-[15px] font-semibold"
          style={{ color: perigo ? 'var(--color-red-700)' : 'var(--color-text-primary)' }}>
          <Icon size={19} aria-hidden="true" /> {lbl}
        </Pressable>
      ))}
    </JanelaBaixo>
  );
}
