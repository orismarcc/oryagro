---
name: oryagro-dados
description: Regras para mexer no banco Supabase do OryAgro com segurança — migrations, correção de dados do usuário, lançamentos manuais (estoque, despesa, registro), gatilhos e contas. Use antes de qualquer SQL, INSERT/UPDATE/DELETE ou migration.
---

# OryAgro — mexer no banco sem estragar nada

Projeto Supabase `yjwwbynuqnfqkjdoexhm` (Postgres 15, plano gratuito — pausa após ~7 dias sem uso; se não responder, verificar `INACTIVE` e restaurar).

## Nunca
- **Criar contas de login nem definir senhas** (nem "provisória", nem a pedido). O app não cria contas; o usuário cria no painel Supabase (Authentication → Add user → Auto Confirm User). `mailer_autoconfirm` está desligado e os e-mails `@oryagro.com` não existem.
- Imprimir `SUPABASE_ACCESS_TOKEN`, anon key ou service role (estão em `.env.local`).
- Dar baixa, estorno ou ajuste de saldo "na mão" (UPDATE em `estoque_insumos.quantidade`). Saldo = efeito das movimentações (gatilho). Corrigir = inserir/editar/excluir a **movimentação** ou o **registro** de origem.
- Somar despesa mãe + filhas (compra da propriedade). Só filhas contam no financeiro; a entrada no estoque fica ligada à mãe.
- Mexer à mão em despesa parcelada (`despesa_parcelas`/`despesa_rateios` com `parcela`): valor, parcelas e partes andam juntos — use a RPC `salvar_parcelamento` (payload de `montarParcelamento`). Mudas de abacaxi: não parcelar até o usuário passar o valor com juros.
- `CREATE POLICY IF NOT EXISTS` (não existe no PG15) — `DROP POLICY IF EXISTS …; CREATE POLICY …`.

## Antes de mudar dados do usuário
1. **Backup** das linhas afetadas em JSON: `C:\Users\Orismar\Documents\Agricultura\oryagro-backups\antes_<assunto>_<AAAA-MM-DD>.json`.
2. Consultar as colunas reais antes de escrever (`information_schema.columns`) — não chutar nomes (já errei `estoque_id`).
3. Fazer tudo em **uma operação**: bloco `DO $$ … $$` (ou transação). Para testar gatilho sem gravar: transação que termina em `RAISE EXCEPTION` (tudo é desfeito).
4. **Verificar com consulta** depois (saldo, vínculo `despesa_id`, `cronograma_atividade_id`, contagens).
5. Contar ao usuário o que mudou e onde está o backup.

Ferramentas: conector MCP do Supabase (`execute_sql`/`apply_migration`) ou, no scratchpad da sessão, `node sql.mjs q.sql` (Management API; devolve só o resultado do último comando). Python no Windows não lê `/tmp` — use caminhos do scratchpad.

## Como os gatilhos trabalham por você
- Registro `feito` com `insumo_id` + quantidade → 1 saída automática (conversão `fn_qtd_na_unidade`). Editar/reabrir/excluir refaz ou estorna.
- Colheita `feita` com quantidade → `producao_registros`.
- `plantio` `feito` em mudas → `plantios.total_plantas` = soma dos transplantes.
- Despesa com entrada vinculada (`estoque_movimentos.despesa_id`): editar ajusta, excluir estorna. **Não há gatilho de INSERT em despesas** — a entrada é criada pelo app (`darEntradaCompra`) ou, em correção manual, por um INSERT em `estoque_movimentos` tipo entrada com `despesa_id`.
- Item de estoque novo nasce com quantidade 0 e recebe uma "entrada".
- Dono do lote entra em `lote_membros` sozinho ao adicionar a 1ª pessoa.

## Migrations (mudança de estrutura)
1. Toda tabela nova: RLS ligado + policy (dono `user_id = auth.uid()` e/ou `is_farm_member()`), `user_id` quando for dado do usuário, índice nas FKs. `SECURITY DEFINER` com `SET search_path = public` e checagem de `auth.uid()`.
2. Aplicar, **verificar com consulta**, salvar o mesmo SQL em `supabase/migrations/AAAAMMDD_nome.sql`.
3. Registrar em `supabase_migrations.schema_migrations`: `version` = `AAAAMMDD` + 2 dígitos (sequência no dia, ordem alfabética dos arquivos), `name` = resto do nome. Histórico local = remoto (hoje 46 = 46).
4. Se o código passa a depender da tabela/coluna/RPC: incluir em `EXPECT` de `scripts/schema-doctor.mjs` e rodar `npm run schema:check`.
5. Correção de dados pontual (não estrutura) **não** vira migration — só backup + registro no CLAUDE.md se for um fato que alguém precisa saber depois.

## Manutenção
Mudou gatilho, regra de RLS, forma de versionar ou caminho de backup → **atualize esta skill e o CLAUDE.md no mesmo commit**.
