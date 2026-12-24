/** Cópia dos dados da propriedade: guardar num arquivo ou trazer uma cópia de volta. */
import React, { useRef, useState } from 'react';
import { Download, FileText, Upload } from 'lucide-react';
import { exportPropriedadeBackup, importPropriedadeBackup } from '../../lib/backupExport';
import { getUserId } from '../../lib/supabase';
import { fmtDate } from '../../lib/format';
import Pressable from '../movimento/Pressable';
import Recado from '../Recado';
import { Escolha } from '../planejar/pecas';

const BOTAO = 'w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-55 flex items-center justify-center gap-2';
const VERDE = { background: 'var(--color-accent-700)' };

function Guardar({ propriedades }) {
  const [id, setId] = useState(propriedades[0].id);
  const [indo, setIndo] = useState(false);
  const [recado, setRecado] = useState(null);
  const guardar = async () => {
    const p = propriedades.find(x => x.id === id);
    setIndo(true);
    setRecado(null);
    const r = await exportPropriedadeBackup(p.id, p.nome).catch(() => ({ success: false }));
    setRecado(r.success ? { texto: 'Pronto! O arquivo está nos seus downloads.' } : { erro: true, texto: 'Não consegui montar a cópia. Confira o sinal e tente de novo.' });
    setIndo(false);
  };
  return (
    <div className="flex flex-col gap-4">
      {propriedades.length > 1 && <Escolha rotulo="Qual propriedade" valor={id} onMudar={setId} opcoes={propriedades.map(p => ({ id: p.id, texto: p.nome }))} />}
      <p className="text-[14.5px] text-muted-foreground leading-snug">Baixa um arquivo com os lotes, atividades, vendas e estoque de <b className="text-foreground">{propriedades.find(x => x.id === id)?.nome}</b>. Guarde num lugar seguro.</p>
      <Recado texto={recado?.texto} erro={recado?.erro} />
      <Pressable tecla tamanho="grande" onClick={guardar} disabled={indo} className={BOTAO} style={VERDE}>
        <Download size={19} aria-hidden="true" />{indo ? 'Montando…' : 'Baixar a cópia'}
      </Pressable>
    </div>
  );
}

function Trazer() {
  const escolher = useRef(null);
  const [copia, setCopia] = useState(null); // { nome, dados }
  const [indo, setIndo] = useState(false);
  const [recado, setRecado] = useState(null);

  const ler = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setCopia(null);
    setRecado(null);
    try {
      const dados = JSON.parse(await f.text());
      if (dados?.format !== 'oryagro-property-backup') throw new Error('formato');
      setCopia({ nome: f.name, dados });
    } catch { setRecado({ erro: true, texto: 'Este arquivo não é uma cópia do OryAgro.' }); }
  };

  const trazer = async () => {
    setIndo(true);
    const r = await getUserId().then(u => importPropriedadeBackup(copia.dados, u)).catch(() => ({ success: false }));
    setIndo(false);
    if (r.success) { setCopia(null); setRecado({ texto: 'Pronto! Feche e abra o app para ver a propriedade.' }); } else setRecado({ erro: true, texto: 'Não consegui trazer a cópia inteira. Veja nas Propriedades se ela apareceu pela metade antes de tentar de novo.' });
  };

  const lotes = (copia?.dados.lotes || []).length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[14.5px] text-muted-foreground leading-snug">Cria uma propriedade nova com o que está no arquivo. O que você tem hoje <b className="text-foreground">não muda</b>.</p>
      <input ref={escolher} type="file" accept=".oryagro,.json" className="hidden" onChange={ler} />
      <Pressable tamanho="grande" onClick={() => escolher.current?.click()} className="card tecla-cartao w-full px-3.5 py-3 flex items-center gap-3 text-left">
        <FileText size={21} className="text-accent-700 flex-shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-[15px] font-bold text-foreground truncate">{copia ? copia.dados.propriedade?.nome || copia.nome : 'Escolher o arquivo'}</span>
          <span className="block text-[13px] text-muted-foreground truncate">{copia ? `${lotes} ${lotes === 1 ? 'lote' : 'lotes'} · cópia de ${fmtDate(String(copia.dados.exportedAt || '').slice(0, 10))}` : 'Termina com .oryagro'}</span>
        </span>
      </Pressable>
      <Recado texto={recado?.texto} erro={recado?.erro} />
      <Pressable tecla tamanho="grande" onClick={trazer} disabled={!copia || indo} className={BOTAO} style={VERDE}>
        <Upload size={19} aria-hidden="true" />{indo ? 'Trazendo…' : 'Trazer de volta'}
      </Pressable>
    </div>
  );
}

export default function GuardarCopia({ propriedades }) {
  const [aba, setAba] = useState('guardar');
  return (
    <div className="flex flex-col gap-4 pb-2">
      <Escolha rotulo="O que fazer" valor={aba} onMudar={setAba} opcoes={[{ id: 'guardar', texto: 'Guardar' }, { id: 'trazer', texto: 'Trazer de volta' }]} />
      {aba === 'guardar' ? <Guardar propriedades={propriedades} /> : <Trazer />}
    </div>
  );
}
