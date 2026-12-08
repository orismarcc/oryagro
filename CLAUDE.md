# OryAgro — guia do projeto para o Claude

## 1. O que é o projeto
App de gestão agrícola (PWA web — **não há app nativo/APK, por decisão do dono**) para o produtor anotar o que faz em cada lote (adubação, defensivo, colheita, compra), controlar estoque e finanças e consultar guias técnicos por cultura. Público: o próprio dono (pequeno produtor em Confresa/MT) e técnicos/membros convidados da propriedade; uso em campo, muitas vezes sem sinal.

## 2. Como eu quero que você trabalhe
- Responda sempre em **português**, inclusive nas mensagens curtas entre ferramentas.
- **Commit só quando eu pedir. Push e deploy (Vercel) só com minha autorização.**
- Teste no navegador o que for visível. A maioria das telas exige login: sem credencial, valide com um harness temporário em `src/main.jsx` e **diga claramente o que não pôde ser testado**. Nunca commite o harness.
- Banco: com o conector MCP do Supabase disponível (`.mcp.json`), aplique a migration você mesmo, **verifique o resultado com uma consulta** e salve o mesmo SQL em `supabase/migrations/AAAAMMDD_nome.sql`; registre em `supabase_migrations.schema_migrations` com `version` = `AAAAMMDD` + 2 dígitos de sequência no dia (ordem alfabética dos arquivos) e `name` = resto do nome (histórico local = remoto). Para testar gatilhos, use transação que termina em `RAISE EXCEPTION` (tudo é desfeito).
- Não invente: em doses, regras agronômicas ou dados do usuário, siga o guia da cultura (`src/data/culturas.js`) e pergunte quando faltar informação.
- **Skills do projeto** (`.claude/skills/`) — use antes de agir:
  - `oryagro-impacto`: o que mais conferir quando mudar X (mapa de dependências).
  - `oryagro-dados`: banco, backup, gatilhos, migrations; nunca criar contas/senhas.
  - `oryagro-pronto`: checklist de pronto, commit, deploy e verificação.
  - `oryagro-agronomia`: doses, defensivos, intervalos, culturas, polpa e preços.
  - `oryagro-tela`: padrão visual/comportamento e harness.
  - **Regra viva:** quando uma regra mudar (padrão visual, gatilho, processo, regra agronômica, dependência nova), atualize a skill correspondente **e** este arquivo **no mesmo commit**.
- **Hooks:** o `pre-commit` (cópia versionada em `scripts/hooks/pre-commit`; instalar com `cp scripts/hooks/pre-commit .git/hooks/pre-commit`) bloqueia o harness (`src/__harness*` ou a linha `?harness` no `src/main.jsx`) e avisa migration não registrada no banco (`scripts/hooks/checar-commit.mjs`). No Claude Code, `.claude/settings.json` lembra de registrar migration e de atualizar a `oryagro-tela` ao editar estilos base (`scripts/hooks/lembrar-migration.mjs`).

## 3. Infraestrutura
| Serviço | Identificador |
|---|---|
| GitHub | `orismarcc/oryagro`, branch `master` |
| Supabase (Postgres, Auth, Storage) | projeto `yjwwbynuqnfqkjdoexhm` |
| Supabase Storage | bucket privado `oryagro-attachments` (fotos dos registros e comprovantes de despesa) |
| Vercel | projeto `oryagro` (`prj_12WbKrOQwd6vR4Zzw8Q7sdchPkAN`, time `team_Ljm5PgjI6A4F49Q2TwF7dNcR`) → https://oryagro.vercel.app — **sem integração Git**: só publica via `vercel --prod` |
| APIs externas (sem chave) | Open-Meteo (clima/geocoding), tiles OSM e Esri ArcGIS |

**Fora do Git (precisam acompanhar a pasta):** `.env.local` (URL/anon key do Supabase + `SUPABASE_ACCESS_TOKEN`), `.vercel/project.json`, `supabase/.temp/` (project-ref usado por `npm run schema:check`), `.git/hooks/pre-commit` (harness + migrations; recriar a partir de `scripts/hooks/pre-commit`). Recriáveis: `node_modules/`, `dist/`.

## 4. Segurança
- O frontend só conhece `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (`src/lib/supabase.js`). **Nunca** coloque `SUPABASE_ACCESS_TOKEN`, service role ou qualquer segredo em variável `VITE_*` nem em código do `src/`. `.env*` e `*.key/*.pem/*.jks` estão no `.gitignore`.
- Toda proteção de dados é **RLS no Postgres**: as 24 tabelas de `public` têm RLS ligado. Padrão: dono por `user_id = auth.uid()`; compartilhamento por propriedade via `farm_members` e as funções `is_farm_member()` / `is_farm_admin()`; sócio de um lote só via `lote_membros` e `is_lote_membro()` / `pode_gerir_lote()` (vê só aquele lote). Tabelas filhas (ex.: `cronograma_atividades`) checam o dono pelo `plantio_id`.
- **Toda tabela nova precisa:** RLS ligado + policy (dono e/ou membro da fazenda); `user_id` quando for dado do usuário; índice nas FKs. Funções `SECURITY DEFINER` devem ter `SET search_path = public` e checar `auth.uid()` quando agirem em nome do usuário.
- Storage: arquivos em `user/<auth.uid()>/...` (policies `anexos_storage_*`); exibir sempre por URL assinada (`createSignedUrls`), nunca bucket público.
- Papéis na UI: `src/lib/permissions.js` (`can(role, FARM_ACTIONS.X)`; papéis `admin` e `technician`). É conveniência de interface — a garantia real é o RLS.
- CSP restritiva em `vercel.json`: todo host externo novo precisa entrar na diretiva certa (`connect-src`, `img-src`…), senão falha em silêncio só em produção.
- Postgres 15: `CREATE POLICY IF NOT EXISTS` não existe — use `DROP POLICY IF EXISTS ...; CREATE POLICY ...` (o `scripts/validate-migrations.js` barra isso no commit).

## 5. Modelo de dados e regras de negócio
`propriedades` → `plantios` (= **lote**, perene ou anual, com mapa GPS e irrigação; `cultura_id` aponta para `src/data/culturas.js`) → `cronograma_atividades` (**registros** do produtor), `despesas`, `vendas` + `venda_parcelas`, `producao_registros`, `atividade_fotos`. Estoque por propriedade: `estoque_insumos` → `estoque_movimentos`. Sócios e rateio: `lote_membros` → `despesa_rateios`; comprovantes em `despesa_anexos`. Outras: `farm_members`, `audit_log`, `curvas_producao`, `simulador_configs`, `ciclos_historico` (uma linha por lote+safra), `compradores`.
- **Lote único (Fase 3, dez/2026)**: não existe mais talhão no app. Perene = `tipo_cultura 'perene'` + `safra_numero` + `safra_inicio` no próprio lote (`src/lib/safra.js`: `ehPerene`, `daSafraAtual`). "Concluir safra" arquiva só o que é da safra (desde `safra_inicio`) e começa a próxima no mesmo lote (`iniciarProximaSafra`). `talhoes` é tabela legada inativa — não usar.

Regras não óbvias:
- **Nada é previsto pelo sistema.** O cronograma do lote é só o que o produtor anota: `status` `feito` (com `data_execucao`) ou `agendado` (com `data_prevista`). `pendente`/`removida` são legado do antigo plano-guia e não aparecem. O guia da cultura (`GuiaCultura.jsx`) é **só consulta**.
- **Estoque, colheita e despesa são mantidos por gatilhos no banco** (migration `20261007_estoque_e_registros_no_banco.sql`). **Nunca dê baixa, estorno ou ajuste de saldo pelo app** — isso contaria em dobro.
  - O saldo do insumo é o efeito das movimentações (`tg_estoque_movimentos_saldo`). Insumo novo nasce com quantidade 0 e recebe uma "entrada".
  - Um registro `feito` com `insumo_id` gera saída automática, com conversão g→kg e mL→L (`fn_qtd_na_unidade`); editar, reabrir ou excluir refaz ou estorna. Máximo de uma saída por registro.
  - Um registro de colheita `feito` com quantidade vira `producao_registros` (`atividade_id`).
  - Um registro `plantio` `feito` com quantidade em `mudas` é transplante: `total_plantas` do lote vira a soma dos transplantes (`tg_cronograma_transplante`). Não atualize plantas pelo app.
  - Editar uma despesa ajusta a entrada vinculada; excluir a despesa estorna.
  - As RPCs `adjust_insumo_quantidade` e `delete_movimento_with_balance` existem só para compatibilidade com versões antigas (não têm efeito no saldo).
- **Estoque mínimo:** `minimo_tipo` `percent` (padrão 25% de `quantidade_referencia`, o nível após a última compra) ou `valor`; o banco recalcula `quantidade_minima`.
- **Gravação offline-safe:** registros, compras e movimentações passam por `src/lib/outbox.js` (insert/update/delete por id gerado no cliente, reenvio em ordem). `cronograma_atividades` **não tem** coluna `user_id`.
- `producaoModelo` por cultura (`planta` = kg/planta × plantas; `ha` = kg/ha × área). Culturas com `cronogramaGuiaCompleto` (ex.: maracujá) mantêm os dias do guia sem reescalonar.
- Receitas = `vendas` (+ `venda_parcelas`); anotações livres = registro categoria `anotacao`.
- **Acesso por lote** (`lote_membros`): Propriedade → "Usuários e acessos" dá acesso à propriedade inteira (`farm_members`, precisa de conta) ou só a alguns lotes. `participa_rateio` separa **sócio** (divide despesas) de **só acesso**; `papel = admin` lança/edita despesas do lote. Entram por e-mail; o `user_id` é ligado sozinho quando a conta com esse e-mail existe ou é criada (`handle_new_user`). O app **não cria contas**.
- **Rateio** (`despesa_rateios`): cada despesa do lote pode ser dividida entre os sócios (partes iguais por padrão, editáveis); cada parte é `pago` ou `pendente`. Pendentes aparecem em destaque no Início até a quitação. Numa parte pendente, `coberto_por` diz quem pagou no lugar (um ou vários, dividido igual); sem marcar, vale o pagador da despesa — o sócio fica devendo a ele até quitar. Contas em `src/lib/rateio.js`.
- **Compra da propriedade:** despesa "mãe" sem `plantio_id` + uma despesa por lote com `despesa_origem_id`. Só as filhas contam no financeiro: `tirarComprasMae` (`lib/despesasCategoria.js`) descarta a mãe em `loadDreRawData` e `loadTodasDespesas` — nunca some as duas. (Até 06/12/2026 o Resumo do Dinheiro somava as mães como "Custos indiretos" e o lucro líquido saía R$ 2.738 menor.) Despesa sem lote que NÃO é mãe continua valendo como custo indireto da propriedade. **Estoque:** a compra de insumo/embalagem com quantidade dá entrada da quantidade TOTAL no estoque da propriedade, ligada à MÃE (`darEntradaCompra` em `useDespesas`; caixa "Dar entrada no estoque", marcada por padrão). Até 05/12/2026 esse caminho não dava entrada — Super Amino, Fipronil 800 e Isca Grão Forte foram lançados à mão no banco.
- **Compra com vários itens (nota, 07/12/2026):** no Anotar → Compra, "+ Outro item desta compra" junta itens da mesma nota fiscal. Cada item é uma despesa própria (categoria, quantidade, entrada no estoque) e todos compartilham `despesas.nota_id` (migration `20261207_despesas_nota.sql`) — **não existe linha de total**, então nenhuma soma conta em dobro. Quem pagou/divisão entre os sócios é feita sobre o total da nota e repartida entre os itens na proporção do valor (`ratearItens` em `lib/notaCompra.js`); o comprovante vai no 1º item e vale para a nota toda. Gravação: `registrarNotaCompra` (`useRateio`). Telas: `rateio/NotaCompraCard` na aba Finanças do lote (itens com editar/excluir; "Quitar" quita todas as partes da pessoa na nota) e pendências do Início agrupadas por nota (`agruparPendencias`). Sem sinal, os itens vão para a fila; divisão e comprovante precisam de conexão (completar depois na aba Finanças).
- **DRE (Mais → Financeiro):** custo = despesas do lote + mão de obra. O uso de um insumo do estoque só entra como custo se o insumo **não** veio de uma compra registrada (entrada com `despesa_id`); senão a compra seria contada duas vezes.

## 6. Convenções de código
- JavaScript (sem TypeScript), React 19 + Vite 6 + Tailwind 4 (`@theme` em `src/index.css` + `src/styles/`; sem `tailwind.config.js`), react-aria-components (BoardUI), framer-motion, lucide-react, Leaflet, jsPDF, recharts. Comentários e textos de UI em português.
- Regras de negócio em **libs puras com testes** (`src/lib/*.js` + `*.test.js`, Vitest em ambiente node); componentes só orquestram.
- **Fontes únicas (não duplique):**
  - Registros, offline e fotos: `src/hooks/useAtividades.js`.
  - Compra = despesa + entrada no estoque: `registrarCompra` em `src/hooks/useDespesas.js`.
  - Sócios, rateio, pendências, comprovantes e compra da propriedade: `src/hooks/useRateio.js` (telas em `src/components/rateio/`).
  - Fila offline: `src/lib/outbox.js`.
  - localStorage: `src/lib/safeStorage.js` (nunca chame `localStorage.setItem` direto).
  - Permissões: `src/lib/permissions.js`.
  - Guia e totais por lote: `src/lib/guia.js`.
  - Ciclo e fases do lote: `src/lib/lifecycle.js`.
  - Análise de solo e calagem: `src/lib/analiseSolo.js`.
  - Etapas do guia aplicadas a um lote (viveiro + plano da análise + cronograma): `etapasDoLote` em `src/lib/etapasLote.js` (Guia e Recomendação usam o mesmo).
  - Recomendação técnica do lote: `src/lib/recomendacao.js` (motor puro) + `src/lib/alternativas.js` (outras opções com nutriente equivalente); tela `components/lote/RecomendacaoDrawer.jsx`.
  - Produto específico indicado por etapa (custo-benefício pela composição, sem preço inventado; defensivo nunca por marca): `src/lib/produtosIndicados.js`.
  - Editar lote: `atualizarLote` em `src/hooks/useSupabaseSync.js` (tela `components/lote/EditarLoteDrawer.jsx`).
  - Correspondência produto ↔ insumo: `matchEstoque` em `src/lib/listaCompras.js`.
  - Culturas: `src/data/culturas.js`.
- Abrir o "Anotar" de qualquer tela: `useAnotar().anotar({ loteId, editar, agendado, data, preenchido })` (`src/context/AnotarContext.jsx`). Novas funcionalidades entram no Anotar, no Início ou em Mais — não crie abas novas sem combinar.
- Armadilhas recorrentes:
  - `parseFloat(x) != null` deixa NaN passar — use `Number.isFinite`.
  - Datas "de hoje" no fuso local: `hojeLocalISO()`; nunca `toISOString()` para data.
  - Modal novo: `createPortal` + z-index acima da barra (z-50).
  - Effects que recarregam por id precisam de flag `cancel` no cleanup.
  - **Rolagem só no `<main>`:** `html`, `body` e `#root` têm `height:100%` e `overflow:hidden`; o contêiner do app usa `height:100%` (nunca `100dvh`, que soma a área segura do PWA instalado e transborda). Não use `scrollIntoView` em campo — o efeito global do `App.jsx` rola só o contêiner certo e zera qualquer rolagem do html/body (rolagem na raiz esconde o topo e desloca o toque no Android).
- Antes de commitar: `npm test` · `npm run lint` (zero `no-unused-vars`; há erros antigos de regras do React Compiler em arquivos legados) · `npm run build`. Com migration: o `pre-commit` roda `scripts/validate-migrations.js`; `npm run schema:check` compara código × banco.

## 7. Publicação
- **Web (PWA):**
  1. `npm run build`
  2. `git push`
  3. `vercel --prod` (o alias `oryagro.vercel.app` atualiza sozinho)
  4. Conferir no navegador: console sem erros e o hash do bundle novo.
- **Banco:** aplicar a migration (MCP ou Management API com `SUPABASE_ACCESS_TOKEN`), verificar e versionar em `supabase/migrations/`.

## 8. Design
- **Design system BoardUI** (dez/2026; tokens em `src/styles/theme.css`, base em `src/index.css`, regras em `AGENTS.md`). Cor principal verde: rampa `--color-accent-*` = emerald (`--color-primary` = accent-700). Fonte única Inter. Cards brancos arredondados (`--radius-card`), topo claro (`gradient-hero` = fundo branco + linha), fundo `neutral-50`. Cada cultura tem cor e emoji próprios (`cultura.cor`, `cultura.emoji`).
- **Cores sempre por token** (`var(--color-neutral-500)`, `var(--color-accent-700)`, classes `text-accent-700` etc.), nunca `hsl(...)`/hex soltos. Transparência: `color-mix(in srgb, X N%, transparent)`. Exceção: gráficos recharts, SVG/canvas, Leaflet e PDF precisam de cor literal (hex) — lista `LITERAL` em `scripts/boardui-cores.mjs`, que converte cores soltas (`node scripts/boardui-cores.mjs .`). Sem `tailwind.config.js` (Tailwind 4 só com `@theme`). Depois de trocar de ramo/pacotes, reiniciar o dev server (senão o CSS fica velho).
- **Componentes BoardUI** em `src/components/base/` (botão, input, select, switch, checkbox, tabs, modal, drawer, toast, chip…; instalar mais com `npx boardui@latest add -y <nome>`, alias `@/`). Tela nova usa esses componentes. Os avisos (`useToast`) já são o Toast do BoardUI.
- **"Pele BoardUI"** = bloco no fim de `src/index.css` que reveste o JSX antigo (texto branco no topo claro, pesos 600, ícones 1.75, botões verdes com gradiente, inputs/selects estilo BoardUI, sem CAIXA ALTA). Ao mexer em estilo e algo "não mudar", conferir esse bloco (usa `!important`).
- Início: pendências de pagamento em destaque e um cartão por **propriedade** (toque abre a propriedade com os lotes); lotes sem propriedade continuam listados.
- **Mobile-first e poucos cliques.** Barra inferior: Início · Agenda · **[Anotar]** · Estoque · Mais. O lote tem 4 abas: Registros · Colheita · Finanças · Lote. Respeitar `env(safe-area-inset-*)` (PWA instalado na tela inicial).
- Linguagem simples de produtor, em português do Brasil; números no formato pt-BR.

## Decisões já tomadas (03/11/2026)
- Histórico de migrations alinhado (45 arquivos = 45 linhas em `supabase_migrations.schema_migrations`).
- Tabelas legadas (`plantio_eventos`, `diario_campo`, `aplicacoes_campo`, `receitas`) removidas.
- Sem APK/Capacitor: o produto é só o PWA web.
- Simplificação (fase 1, 02/12/2026): Financeiro só com DRE (Comparativo e Ranking removidos); sem WhatsApp nas Configurações (tabelas `whatsapp_*` seguem no banco, sem uso); "Compradores e vendas" só aparece no Mais depois da 1ª venda; a tela da cultura não lista lotes (só "Novo lote" ao cadastrar + Manejo + Guia).
- Simplificação (fase 2, 03/12/2026):
  - **Agenda** e cronograma do lote (Registros → Calendário/Lista) usam o mesmo calendário mensal (`components/agenda/CalendarioMes.jsx`, lógica pura em `lib/calendario.js`): bolinhas por estado (atrasado · agendado · financeiro · feito), toque no dia mostra o que tem nele.
  - **Dinheiro** (`DinheiroPage`, Mais → Dinheiro, só admin): abas Resumo (card **"Para onde vai o dinheiro"** + DRE + atalho de Compradores quando há venda) · Projeções (kg e R$; `dinheiro/ProjecoesPainel`) · Sócios (pendências + quem pagou o quê por lote). Relatório financeiro e Crédito rural (PDF) no topo. Substitui Financeiro + Análise.
  - **Planejar cultura** (`PlanejarPage`): Simular · Comparar · Doses numa tela só (substitui Simulador, Comparar culturas e Calculadora no Mais).
  - Backup e Histórico de alterações saíram da página da propriedade e foram para **Configurações → Dados da fazenda** (só para quem administra a propriedade).
  - Aba Lote: mapa, irrigação e curva de produção ficam em **"Mais detalhes"**, recolhido.
  - Modais de tela cheia usam `z-[70]` (a barra inferior é `z-50`).
  - **Compra da propriedade "Entre as pessoas"** (padrão; `lib/rateio.js` → `pessoasDosLotes`/`ratearEntrePessoas`): o valor é dividido igual entre as pessoas escolhidas, mesmo de lotes diferentes (a mesma pessoa é reconhecida pelo e-mail); quem está em 2 lotes tem a parte dividida entre eles; cada lote recebe a soma das partes com o rateio já gravado e a descrição "Rateio entre N pessoa(s)…". O modo "Valor por lote" continua. Quem pagou pode ser de outro lote (`pagador_membro_id` aponta para o membro dele lá; política `lote_membros_ler_credor`).
  - **Dono entra como sócio** (trigger `trg_lote_membros_inclui_dono`): ao adicionar a 1ª pessoa a um lote, o dono (`plantios.user_id`) entra junto em `lote_membros` com `participa_rateio = true` — a divisão de despesas só enxerga quem está na lista.
  - **Projeções** (dez/2026, `dinheiro/ProjecoesPainel` + peças em `dinheiro/projecoes/`): o **período tem UM card só** (total animado + conta em 3 passos + colunas por ano); **todo o resto é por ano**: card "Quando a produção se firma" (rampa % do pleno até o 1º ano com TODOS os lotes plenos = receita de cruzeiro, `anoConsolidacao`; colheita única/por fruto fica fora) e um `AnoCard` por ano (colheita, fresco × polpa, por cultura com a **fase** — 1º ano / crescendo x% / plena / colheita do ciclo — e por lote). Depois: destino e preços (só configuração), próximas colheitas, histórico. Período 1 a 5 anos (padrão 1), começando no 1º ano com colheita (procura até 3 anos à frente).
  - **In natura + polpa juntos** (`lib/projecaoMix.js`, testado): por fruta (`FRUTAS_POLPA`), % da colheita que vira polpa (controle deslizante), R$/kg fresco, R$/kg polpa e rendimento %; receita = fresco + polpa. Rendimento de referência só onde há (`RENDIMENTO_REF`: maracujá 35, cupuaçu 38, acerola 70); preço da polpa NUNCA é inventado (sem ele a polpa fica R$ 0 com aviso). Mostra o preço de empate da polpa (R$/kg fresco ÷ rendimento). **Colheita única** (`colheitaUnica`: `tipoCultura === 'anual'` ou por fruto — abacaxi, mandioca, melancia, quiabo, folhosas): a produção do ciclo entra UMA vez, no ano da etapa colheita do guia, e acaba (sem continuidade); fora da rampa/consolidação. Perenes seguem a curva pela idade. Cultura sem rendimento em `cropYields` usa `venda.producaoKgPorHa` × área × pegamento (`kgPlenoLote`). Cultura vendida **por fruto** (`venda.unidade === 'fruto'`, abacaxi): conta em frutos — **1 fruto por planta × pegamento, no ano da colheita do guia** (etapa tipo colheita, dia 450; não pela curva anual, que contava safra em 2027) — e R$/fruto; soca não entra; na polpa o rendimento é **kg de polpa por fruto** (sem padrão). O mix fica no aparelho (`localStorage` `oryagro.projecoes.mix.v1`). `ProjecaoReceitaCard` antigo foi removido.
- **Despesas por categoria** (06/12/2026; Dinheiro → Resumo, logo abaixo dos filtros, que ele respeita: ano/safra, propriedade, cultura): `dinheiro/despesas/DespesasCategoriasCard` — total animado, leitura rápida (maior categoria e sua maior subcategoria), rosca por categoria (tocar escolhe), lista categoria → subcategorias (% da categoria) → lançamentos (5 maiores, com data e lote) e "Mês a mês" em colunas empilhadas (com categoria escolhida mostra só ela; tocar no mês detalha). Contas puras e testadas em `lib/despesasCategoria.js` (`agruparPorCategoria`, `serieMensal`, `tirarComprasMae`). Cor fixa por categoria em `dinheiro/despesas/cores.js`. Conta só despesas lançadas (não o uso de estoque sem compra nem `mao_obra_total` legado).
- **Planejar → Doses: o campo "Mão de obra" é só estimativa** — NÃO grava `plantios.mao_obra_total` (gravava e virava custo real sem o produtor perceber). Mão de obra real = despesa categoria "Mão de Obra".
  - **Fileira dupla** (abacaxi; `cultura.fileiraDupla.entreLinhas`): plantas/ha = 2 × 10.000 ÷ ((rua + entre linhas da dupla) × entre plantas) — helpers `plantasPorHectare`/`densidadePadrao`/`textoEspacamento` em `hooks/useSimulador.js`; gravado em `plantios.espacamento_fileira_dupla` (nulo = simples). Padrão do abacaxi 0,90 × 0,40 × 0,35 m = 43.956 plantas/ha.
  - **Início:** "Para fazer" e "Últimos registros" começam recolhidos (resumo em vermelho se houver atrasados).
- **Recomendação técnica** (03/12/2026; Registros → "Recomendação técnica"): casa as etapas do guia com os registros (melhor par, nº da série, janela de datas), ancora no transplante real (atraso empurra as fases do campo), recupera só a última perdida de cada série e nunca antes da data do guia, remaneja agendados antigos cuja fase ainda não chegou. **Intervalo mínimo em TODA a recomendação** (recuperadas, próximas, ciclo e agendados): pulverizações ≥ 3 dias entre si e adubações de solo/fertirrigação ≥ 3 dias entre si — a de depois é afastada (máx. 15 dias, motivo no item) e o cálcio vai por último (nunca no mesmo dia que fosfato/sulfato). Cada etapa traz alternativas com a mesma quantidade de N/P₂O₅/K₂O; foliares só em concentração de referência ou "dose do rótulo"; defensivos sem dose (Agrofit). Análise do lote (pH, K, Mg, Zn, V%) ordena e gera avisos. "Agendar" atualiza a data do agendado existente ou cria um novo. Além dos próximos 30 dias, mostra o **resto do ciclo** (até o fim do guia) agrupado por mês, com alternativas em cada etapa (`rec.ciclo`).
- Supabase no plano gratuito **pausa após ~7 dias sem uso** (status `INACTIVE`). Se o app não carregar dados, verifique e reative (painel do Supabase → Restore, ou `POST /v1/projects/yjwwbynuqnfqkjdoexhm/restore`).
