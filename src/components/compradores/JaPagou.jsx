/** Confirma o recebimento de uma parcela, na data em que o dinheiro entrou. */
import React, { useState } from 'react';
import { hojeLocalISO } from '../../hooks/useAtividades';
import { updateParcela } from '../../hooks/useCompradores';
import { fmtBRL, fmtDate } from '../../lib/format';
import Campo from '../Campo';
import Recado from '../Recado';
import Pressable from '../movimento/Pressable';

export default function JaPagou({ parcela, onPago }) {
  const hoje = hojeLocalISO();
  const [data, setData] = useState(hoje);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  const confirmar = async () => {
    setIndo(true);
    setErro('');
    const ok = await updateParcela(parcela.id, { status: 'pago', dataPagamento: data }).catch(() => null);
    setIndo(false);
    if (ok) onPago(parcela); else setErro('Não consegui gravar. Confira o sinal e tente de novo.');
  };
  return (
    <div className="flex flex-col gap-4 pb-2">
      <div>
        <p className="text-[28px] font-bold text-foreground leading-tight">{fmtBRL(parcela.valor)}</p>
        <p className="text-[14.5px] text-muted-foreground mt-0.5">{parcela.comprador_nome || 'Sem comprador'} · vencimento {fmtDate(parcela.data_vencimento)}</p>
      </div>
      <Campo rotulo="Quando pagou?" tipo="date" valor={data} max={hoje} onMudar={setData} />
      <Recado texto={erro} erro />
      <Pressable tecla tamanho="grande" onClick={confirmar} disabled={indo || !data || data > hoje}
        className="w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
        {indo ? 'Salvando…' : 'Confirmar pagamento'}
      </Pressable>
    </div>
  );
}
