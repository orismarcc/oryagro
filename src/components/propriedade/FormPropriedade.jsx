/** FormPropriedade — criar uma propriedade ou mudar o nome/descrição de uma que já existe. */
import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { createPropriedade, updatePropriedade } from '../../hooks/useSupabaseSync';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';

export default function FormPropriedade({ aberta, propriedade, onFechar, onSalvo }) {
  return (
    <JanelaBaixo aberta={aberta} onFechar={onFechar} titulo={propriedade ? 'Editar propriedade' : 'Nova propriedade'}>
      <Campos propriedade={propriedade} onSalvo={onSalvo} />
    </JanelaBaixo>
  );
}

function Campos({ propriedade, onSalvo }) {
  const [nome, setNome] = useState(propriedade?.nome || '');
  const [descricao, setDescricao] = useState(propriedade?.descricao || '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);

  const salvar = async (e) => {
    e.preventDefault();
    if (!nome.trim() || salvando) return;
    setSalvando(true);
    setErro(false);
    const dados = { nome: nome.trim(), descricao: descricao.trim() || null };
    const row = propriedade ? await updatePropriedade(propriedade.id, dados) : await createPropriedade(dados);
    setSalvando(false);
    if (row) onSalvo(row); else setErro(true);
  };

  return (
    <form onSubmit={salvar} className="flex flex-col gap-3 pt-1 pb-2">
      <label className="text-[13px] font-semibold text-foreground">Nome
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex.: Sítio Portuga" required
          className="w-full mt-1 px-3 py-3 rounded-xl text-[16px] font-normal" />
      </label>
      <label className="text-[13px] font-semibold text-foreground">Descrição (se quiser)
        <input value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Ex.: 5 ha, perto do rio"
          className="w-full mt-1 px-3 py-3 rounded-xl text-[16px] font-normal" />
      </label>
      {erro && <p className="text-[13px] font-semibold" style={{ color: 'var(--color-red-700)' }}>Não consegui salvar. Confira a internet e tente de novo.</p>}
      <Pressable tecla tamanho="grande" type="submit" disabled={salvando || !nome.trim()}
        className="mt-1 rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
        style={{ background: 'var(--color-accent-700)' }}>
        {salvando && <Loader2 size={17} className="animate-spin" />} {propriedade ? 'Salvar' : 'Criar propriedade'}
      </Pressable>
    </form>
  );
}
