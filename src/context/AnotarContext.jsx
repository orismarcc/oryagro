/**
 * AnotarContext — abre o "Anotar" de qualquer tela, com uma única instância.
 *
 *   const { anotar, versao } = useAnotar();
 *   anotar();                       // escolhe os lotes na hora
 *   anotar({ loteId });             // já com o lote marcado
 *   anotar({ editar: atividade });  // edita um registro
 *   anotar({ agendado: true });     // já no modo Agendar
 *   anotar({ data: '2026-10-10' }); // já com a data escolhida (Agenda)
 *   anotar({ preenchido: {...} });  // campos já preenchidos (etapa do Guia)
 *   anotar({ preenchido, perguntarOque: true }); // "Usei" do Estoque: mantém o produto e pergunta o que fez
 *   anotar({ compra: true, preenchido });         // "Comprei" do Estoque
 *
 * `versao` muda a cada gravação: listas que dependem dos registros usam como
 * dependência para recarregar sozinhas (Início, lote, agenda).
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AnotarSheet from '../components/AnotarSheet';

const AnotarCtx = createContext({ anotar: () => {}, versao: 0, avisarMudanca: () => {} });

export function AnotarProvider({ lotes = [], onAbrir, onSalvo, children }) {
  const [estado, setEstado] = useState({ open: false, loteId: null, editar: null, agendado: false, data: null, preenchido: null, compra: false, perguntarOque: false, n: 0 });
  const [versao, setVersao] = useState(0);

  const anotar = useCallback((opts = {}) => {
    onAbrir?.();
    setEstado(s => ({ open: true, loteId: opts.loteId ?? null, editar: opts.editar ?? null, agendado: !!opts.agendado, data: opts.data ?? null, preenchido: opts.preenchido ?? null, compra: !!opts.compra, perguntarOque: !!opts.perguntarOque, loteSugerido: opts.loteSugerido, n: s.n + 1 }));
  }, [onAbrir]);

  const avisarMudanca = useCallback(() => setVersao(v => v + 1), []);

  // Quando a fila offline sobe (diminui), as listas recarregam com o dado real.
  const filaAnterior = useRef(null);
  useEffect(() => {
    const onFila = (e) => {
      const size = e?.detail?.size ?? 0;
      if (filaAnterior.current != null && size < filaAnterior.current) avisarMudanca();
      filaAnterior.current = size;
    };
    window.addEventListener('oryagro:outbox-change', onFila);
    return () => window.removeEventListener('oryagro:outbox-change', onFila);
  }, [avisarMudanca]);

  return (
    <AnotarCtx.Provider value={{ anotar, versao, avisarMudanca }}>
      {children}
      <AnotarSheet
        open={estado.open}
        lotes={lotes}
        loteInicialId={estado.loteId}
        editar={estado.editar}
        agendadoInicial={estado.agendado}
        dataInicial={estado.data}
        preenchido={estado.preenchido}
        compra={estado.compra}
        perguntarOque={estado.perguntarOque}
        loteSugerido={estado.loteSugerido}
        aberturaId={estado.n}
        onClose={() => setEstado(s => ({ ...s, open: false }))}
        onSaved={() => { avisarMudanca(); onSalvo?.(); }}
      />
    </AnotarCtx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAnotar = () => useContext(AnotarCtx);
