---
name: oryagro-impacto
description: Mapa de dependências do OryAgro — use ANTES de alterar qualquer regra, tabela, hook, cultura, preço, despesa, estoque, colheita, rateio ou projeção, para saber o que mais precisa ser conferido e mantido igual em todos os caminhos.
---

# OryAgro — o que mais muda quando eu mudo X

Regra de ouro: **uma regra = uma fonte**. Antes de editar, ache a fonte única (CLAUDE.md §6) e todos os lugares que a leem. Mudança em um caminho só (ex.: Anotar, mas não Compra da propriedade) é o bug mais repetido deste projeto — foi assim que a compra rateada ficou sem entrada no estoque até 05/12/2026.

## Mapa

| Se mexer em… | Confira também |
|---|---|
| **Despesa / compra** (`useDespesas.registrarCompra`, `darEntradaCompra`, `acharItemEstoque`, `CATS_ESTOQUE`) | Anotar → Compra (`AnotarSheet.jsx`); Compra da propriedade (`useRateio.registrarCompraPropriedade` + `rateio/CompraPropriedadeSheet.jsx`); gatilho `tg_despesa_estoque` (editar/excluir despesa ajusta a entrada); Dinheiro (`loadDreRawData` → `buildDreMap` → `lib/contaLote.js` e `loadTodasDespesas` tiram a MÃE com `tirarComprasMae`); card "Para onde vai o dinheiro" (`lib/despesasCategoria.js`, `dinheiro/despesas/` — categoria/subcategoria nova precisa de cor em `cores.js`); `CATEGORIAS_DESPESA`; relatório PDF (`relatorioFinanceiroPdf.js`); Sócios/pendências (`lib/rateio.js`). |
| **Compra com vários itens / nota** (`despesas.nota_id`, `lib/notaCompra.js`, `registrarNotaCompra`) | Anotar → Compra (itens + "Outro item"), `rateio/NotaCompraCard` (aba Finanças do lote, via `agruparPorNota`), pendências do Início (`agruparPendencias` — `loadPendencias` precisa trazer `nota_id`), rateio por item (`ratearItens`), comprovante no 1º item. Toda lista nova de despesas deve agrupar por `nota_id`; a busca da aba Finanças (`lib/despesasBusca.js`) filtra os grupos (nota inteira). |
| **Estoque** (itens, movimentos, mínimo) | Saldo é SÓ gatilho (`tg_estoque_movimentos_saldo`) — nunca somar/baixar pelo app; `fn_qtd_na_unidade` (g→kg, mL→L, mudas=un; espelho em `qtdNaUnidadeDoEstoque`); `matchEstoque` (`lib/listaCompras.js`); Lista de compras; DRE (insumo com entrada `despesa_id` não vira custo de novo); estoque mínimo (`minimo_tipo`). |
| **Registro / atividade** (`cronograma_atividades`, `useAtividades`) | Outbox offline (`lib/outbox.js`, id gerado no cliente); gatilhos: `tg_atividade_sync` (saída de insumo), colheita → `producao_registros`, `plantio` em mudas → `total_plantas` (`tg_cronograma_transplante`); Agenda + calendário do lote (`lib/calendario.js`); Recomendação (`lib/recomendacao.js` casa guia × registros); Caderno de campo PDF; Início ("Para fazer", "Últimos registros"). Tabela **não tem** `user_id`. |
| **Colheita / produção** | `producao_registros` (gatilho); aba Colheita do lote; Projeções → "Já registrado em colheitas" (`AnoCard realizado`) e calibração; `curvas_producao`; vendas. |
| **Cultura** (`src/data/culturas.js`) | Guia (`GuiaCultura.jsx`, `lib/guia.js`), `etapasDoLote` (`lib/etapasLote.js`), Recomendação + alternativas + `produtosIndicados`, simulador (`hooks/useSimulador.js`: `plantasPorHectare`, `producaoModelo`, `fileiraDupla`), Projeções (`cropYields`, `venda.unidade`, `venda.producaoKgPorHa`, `tipoCultura`, dia da etapa colheita → `diaColheitaGuia`), `lifecycle.js`, cor e desenho (`data/iconesCulturas.js`). Mudar o nome de uma etapa solta o que a pessoa alterou nela (`plantios.guia_ajustes`, chave = fase + nome): migrar a chave junto. Rodar os testes do simulador e de `projecaoMix`. Regras de conteúdo: skill **oryagro-agronomia**. |
| **Preço** (`src/data/precos.js`, `venda.precoUnitario`) | Planejar inteiro (`calcularSimulacao`, `lib/planejar.js`, PDF `lib/comparacaoPdf.js`; ajuste salvo da pessoa e preço pago no estoque sobrepõem o padrão), Projeções (mix salvo no aparelho em `oryagro.projecoes.mix.v1` pode sobrepor — usuário pode ter valor antigo salvo). |
| **Tempo da cultura / mão de obra** (`lib/tempoCultura.js`) | `calcularSimulacao` (custo por mês de ciclo), `mediaNoTempo`, `vezesParaMeta`, `AjustesConta`, comparação e PDF |
| **Projeções** (`lib/projecaoMix.js`, `dinheiro/projecoes/previsao.js` — também a resposta de "Quanto vou receber?" —, `dinheiro/ProjecoesPainel.jsx`, `dinheiro/projecoes/*`) | `colheitaUnica` (anual ou por fruto = 1 vez, fora da consolidação); `kgPlenoLote` (fallback `producaoKgPorHa`); `frutosNoAno`; período começa no 1º ano com colheita; PDF financeiro; CLAUDE.md "Projeções". Testes em `projecaoMix.test.js`. |
| **Lote** (`plantios`, `atualizarLote`) | Safra perene (`lib/safra.js`), concluir safra/`ciclos_historico`, mapa GPS, irrigação, `espacamento_fileira_dupla`, `lote_membros` (dono entra como sócio por gatilho), Projeções (área, plantas, sobrevivência, data de plantio). Talhão é legado — não usar. |
| **Sócios / rateio** (`despesa_rateios`, `lote_membros`) | `lib/rateio.js` (`pessoasDosLotes`, `ratearEntrePessoas`, `coberto_por`), pendências no Início, Dinheiro → Quem deve a quem? (`SociosPainel`, `PainelDinheiro`), RLS `is_lote_membro`/`pode_gerir_lote`, política `lote_membros_ler_credor`. |
| **Convite** (`convites`, `lib/convite.js`, `useConvites`) | `AcessoPorLote`, `MembrosLoteCard`, `LoginPage`, `ConvitePage`, `useAuth` (limpa o endereço), `emailVisivel` onde aparece e-mail de membro, trigger que liga conta por e-mail |
| **Compensação / acerto** (`lib/compensacao.js`, tabela `acertos`, `despesa_rateios.acerto_id`, RPCs `acertar_pendencias`/`desfazer_acerto`) | `PendenciasCard` (Início e Sócios), `AcertosCard`, `loadPendencias` (precisa de `email`/`user_id` do membro e dos credores para juntar a pessoa entre lotes), `quitarRateio` (reabrir solta `acerto_id`), `credoresDaParte`/`coberto_por` (2+ credores ficam fora). Mudou quem é credor de uma parte → confira a compensação. Saldo líquido nunca é gravado. |
| **Compra parcelada** (`lib/parcelamento.js`, `despesa_parcelas`, `despesas.valor_a_vista`, `despesa_rateios.parcela`/`vence_em`, RPC `salvar_parcelamento`) | `useParcelamento` (parcelar/voltar/Paguei; `loadMinhasContasPagar` alimenta Início, Dinheiro, Agenda e Mais), `salvarRateio` (reparte pelas parcelas), `loadPendencias` (só vencidas), `rateioDaNota`/`agruparPendencias`/`resumoPorSocio` (`aVencer`), `DespesaExtras`/`PartesDaCompra` (linhas somadas por sócio), `startEdit` do TabDespesas (`colapsarRateio`; valor travado), `ContasPagarCard`, Anotar → Compra. Mexeu em `despesa_rateios` ou no valor da despesa → pense na despesa parcelada (várias linhas por sócio). |
| **Permissões / acesso** | `lib/permissions.js` (só UI) **e** RLS no banco (a garantia real); `farm_members` × `lote_membros`; o app nunca cria contas. |
| **Tabela/coluna nova** | RLS + policy + índice nas FKs; migration versionada (skill **oryagro-dados**); `scripts/schema-doctor.mjs` (`EXPECT`) se o código depender dela; backup/export (`lib/backupExport.js`). |
| **Host externo** (API, imagem, fonte) | CSP em `vercel.json` — sem isso falha em silêncio só em produção. |
| **localStorage** | Sempre via `lib/safeStorage.js`; mudou o formato → mude a chave (`.v2`) ou trate lixo. |
| **Tela / estilo** | skill **oryagro-tela** (tokens, Pele BoardUI, z-index, rolagem). |

## Como usar
1. Ache a linha da tabela; abra cada arquivo citado e confira se a regra nova vale lá também (mesmas travas em todos os caminhos: Anotar, Compra da propriedade, edição, exclusão, offline).
2. Dados que já existem no banco foram afetados pela regra antiga? Ofereça corrigir (skill **oryagro-dados**).
3. Fechou: skill **oryagro-pronto**.

## Manutenção
Este mapa é vivo. Criou fonte única nova, moveu arquivo, descobriu dependência que não estava aqui ou mudou um gatilho → **atualize esta skill no mesmo commit**.
