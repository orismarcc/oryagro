---
name: oryagro-agronomia
description: Regras de conteúdo agronômico do OryAgro — doses, defensivos, foliares, intervalos entre aplicações, culturas (perene x anual, por fruto), produção, rendimento de polpa e preços. Use ao escrever guia de cultura, recomendação, alternativas, produtos indicados, projeções ou ao lançar uma aplicação do produtor.
---

# OryAgro — conteúdo agronômico

Público: pequeno produtor em Confresa/MT, uso em campo. Errar dose custa dinheiro e lavoura. **Na dúvida, pergunte — nunca invente.**

## Doses e produtos
- Fonte: o guia da cultura em `src/data/culturas.js`. Faltou informação → perguntar ao usuário.
- **Adubos de solo/fertirrigação**: alternativas sempre com a MESMA quantidade de nutriente (N, P₂O₅, K₂O) — `lib/alternativas.js`.
- **Foliares**: só concentração de referência ou "dose do rótulo". Nada de dose inventada.
- **Defensivos** (inseticida, fungicida, herbicida, formicida): **nunca** marca nem dose — orientar Agrofit/receituário agronômico. `lib/produtosIndicados.js` escolhe produto por composição/custo-benefício, sem preço inventado.
- Quando o produtor conta o que aplicou, registrar **o que ele disse** (produto, quantidade, dose, forma de aplicar) — ex.: "100 mL em 20 L de água, pulverização foliar com bomba elétrica". Quantidade gasta no registro (`insumo_id` + quantidade) → o gatilho baixa o estoque.

## Intervalos (toda a recomendação)
- Pulverizações ≥ 3 dias entre si; adubações de solo/fertirrigação ≥ 3 dias entre si. A posterior é afastada (máx. 15 dias, com motivo).
- **Cálcio por último**, nunca no mesmo dia que fosfato/sulfato.
- Nada recuperado antes da data do guia; só a última perdida de cada série.
- O guia é ponto de partida: a pessoa pode mudar dose e dia ou pular etapa **no lote dela** (`lib/guiaLote.js`). Nunca corrigir o guia da cultura por causa de um lote, nem mudar o lote sem ela pedir.

## Culturas e produção
- `tipoCultura 'perene'`: produz pela curva de idade (`curvas_producao`/curva da cultura), chega à plena e continua.
- **Anual / colheita única** (`colheitaUnica`: anual OU vendida por fruto — abacaxi, mandioca, melancia, quiabo, folhosas): a produção do ciclo entra UMA vez, no ano da etapa colheita do guia, e acaba. Não entra na rampa/consolidação.
- **Por fruto** (`venda.unidade === 'fruto'`, abacaxi): 1 fruto por planta × pegamento, no ano da colheita do guia; R$/fruto; soca não conta. Polpa em kg de polpa por fruto (sem padrão).
- `producaoModelo`: `planta` (kg/planta × plantas) ou `ha` (kg/ha × área). Sem rendimento em `cropYields` → `venda.producaoKgPorHa` × área × pegamento.
- Fileira dupla (abacaxi): plantas/ha = 2 × 10.000 ÷ ((rua + entre linhas) × entre plantas). Padrão 0,90 × 0,40 × 0,35 m = 43.956/ha.
- Culturas com `cronogramaGuiaCompleto` (maracujá) mantêm os dias do guia sem reescalonar.

## Polpa e preços
- Rendimento de referência só onde há fonte (`RENDIMENTO_REF`: maracujá 35%, cupuaçu 38%, acerola 70%); demais usam padrão editável.
- **Preço da polpa nunca é inventado**: sem preço informado, polpa = R$ 0 com aviso.
- Preços padrão de venda/insumo em `src/data/precos.js` e `venda.precoUnitario`; são referência editável, não verdade.

## Linguagem
Simples, de produtor, pt-BR, números no formato brasileiro (1.234,5 kg; R$ 7,00). Nada é "previsto pelo sistema" no cronograma — o guia é só consulta; o cronograma é o que o produtor anota.

## Manutenção
Mudou regra agronômica, referência de rendimento, intervalo ou forma de contar produção → **atualize esta skill (e o CLAUDE.md) no mesmo commit**.
