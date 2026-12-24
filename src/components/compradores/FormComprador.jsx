/** Novo comprador / mudar dados: nome e telefone primeiro, o resto em "Mais detalhes". */
import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { upsertComprador } from '../../hooks/useCompradores';
import { TIPOS, formatarDocumento, formatarTelefone } from '../../lib/compradores';
import Campo from '../Campo';
import Recado from '../Recado';
import Recolher from '../inicio/Recolher';
import Pressable from '../movimento/Pressable';
import { Escolha } from '../planejar/pecas';

const Pergunta = ({ texto, children }) => <div><p className="text-[14px] font-semibold text-foreground mb-1.5">{texto}</p>{children}</div>;

export default function FormComprador({ comprador, onSalvo }) {
  const c = comprador || {};
  const [f, setF] = useState({
    nome: c.nome || '', telefone: formatarTelefone(c.telefone), tipo: c.tipo || 'varejo', cidade: c.cidade || '',
    tipoDocumento: c.tipo_documento || 'cpf', documento: formatarDocumento(c.documento, c.tipo_documento), observacao: c.observacao || '', status: c.status || 'ativo',
  });
  const [detalhes, setDetalhes] = useState(false);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  const por = (campo, limpar = (v) => v) => (v) => { setF(x => ({ ...x, [campo]: limpar(v) })); setErro(''); };

  const salvar = async (e) => {
    e.preventDefault();
    if (indo || !f.nome.trim()) return;
    setIndo(true);
    const row = await upsertComprador({
      id: c.id, nome: f.nome.trim(), telefone: f.telefone.replace(/\D/g, ''), tipo: f.tipo, cidade: f.cidade.trim(),
      tipoDocumento: f.tipoDocumento, documento: f.documento.replace(/\D/g, ''), observacao: f.observacao.trim(), status: f.status,
    }).catch(() => null);
    setIndo(false);
    if (row) onSalvo(row); else setErro('Não consegui salvar. Confira o sinal e tente de novo.');
  };

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4 pb-2">
      <Campo rotulo="Nome" valor={f.nome} onMudar={por('nome')} placeholder="Pessoa, feira ou mercado" autoComplete="off" />
      <Campo rotulo="Telefone" tipo="tel" valor={f.telefone} onMudar={por('telefone', formatarTelefone)} placeholder="(00) 00000-0000" autoComplete="off" />
      <div>
        <button type="button" onClick={() => setDetalhes(d => !d)} aria-expanded={detalhes} className="w-full min-h-11 flex items-center justify-between text-[14.5px] font-semibold text-accent-700">
          Mais detalhes <ChevronDown size={18} aria-hidden="true" className={`transition-transform duration-300 ${detalhes ? 'rotate-180' : ''}`} />
        </button>
        <Recolher aberto={detalhes}>
          <div className="flex flex-col gap-4 pt-2">
            <Pergunta texto="Compra como?"><Escolha rotulo="Compra como" opcoes={TIPOS} valor={f.tipo} onMudar={por('tipo')} /></Pergunta>
            <Campo rotulo="Cidade" valor={f.cidade} onMudar={por('cidade')} />
            <Pergunta texto="Documento">
              <Escolha rotulo="Tipo de documento" opcoes={[{ id: 'cpf', texto: 'CPF' }, { id: 'cnpj', texto: 'CNPJ' }]} valor={f.tipoDocumento}
                onMudar={(t) => setF(x => (x.tipoDocumento === t ? x : { ...x, tipoDocumento: t, documento: '' }))} />
            </Pergunta>
            <Campo rotulo={f.tipoDocumento === 'cnpj' ? 'CNPJ' : 'CPF'} valor={f.documento} inputMode="numeric" onMudar={por('documento', v => formatarDocumento(v, f.tipoDocumento))}
              placeholder={f.tipoDocumento === 'cnpj' ? '00.000.000/0000-00' : '000.000.000-00'} />
            <Campo rotulo="Anotação" area valor={f.observacao} onMudar={por('observacao')} />
            <Pergunta texto="Ainda compra de você?"><Escolha rotulo="Ainda compra" opcoes={[{ id: 'ativo', texto: 'Sim' }, { id: 'inativo', texto: 'Não compra mais' }]} valor={f.status} onMudar={por('status')} /></Pergunta>
          </div>
        </Recolher>
      </div>
      <Recado texto={erro} erro />
      <Pressable tecla tamanho="grande" type="submit" disabled={indo || !f.nome.trim()}
        className="w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
        {indo ? 'Salvando…' : 'Salvar'}
      </Pressable>
    </form>
  );
}
