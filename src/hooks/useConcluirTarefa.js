/**
 * "Feito" com Desfazer (Início e tela do lote). `trocar(linha)` atualiza a
 * lista de quem usa, para a próxima tarefa entrar sem esperar a releitura.
 */
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useAnotar } from '../context/AnotarContext';
import { concluirLancamento, reabrirLancamento, hojeLocalISO } from './useAtividades';

export function useConcluirTarefa(trocar) {
  const toast = useToast();
  const { avisarMudanca } = useAnotar();
  const [concluindo, setConcluindo] = useState(null);
  const [ultimaFeita, setUltimaFeita] = useState(null);

  const gravar = async (a, fn, erro, depois) => {
    setConcluindo(a.id);
    try {
      const r = await fn();
      if (!r) { toast.error(erro); return; }
      trocar({ ...a, ...r });
      setUltimaFeita(depois);
      avisarMudanca();
    } finally {
      setConcluindo(null);
    }
  };

  const concluir = (a) => gravar(a, () => concluirLancamento(a, hojeLocalISO()), 'Não foi possível marcar como feito.', a);
  // `ultimaFeita` ainda tem a data prevista original
  const desfazer = () => gravar(ultimaFeita, () => reabrirLancamento(ultimaFeita), 'Não foi possível desfazer.', null);

  return { concluir, desfazer, concluindo, ultimaFeita };
}
