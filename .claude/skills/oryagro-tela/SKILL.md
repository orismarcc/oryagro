---
name: oryagro-tela
description: Padrão visual e de comportamento das telas do OryAgro (BoardUI, tokens de cor, Pele BoardUI, modais, rolagem, mobile/PWA, offline, animações) e como testar no harness. Use ao criar ou alterar qualquer componente, tela, modal, card ou estilo.
---

# OryAgro — padrão de tela

Regras completas do design system: `AGENTS.md` (BoardUI) + CLAUDE.md §8. Resumo do que mais quebra:

## Visual
- **Tema Sálvia (claro, sem branco puro)**: `src/styles/tema.css`, gerado por `npm run tema`. 50–200 fundo/borda claros, 500–900 texto escuro; 100–300 nunca é texto. Nada de `#fff`/`bg-white` novo: cartão = `var(--color-card)`, campo rebaixado = `neutral-100`. Letra branca só sobre `background: var(--color-accent-700)` e afins. Mudou cor de cultura → `npm run tema`. Conferir contraste ≥ 4:1 no navegador.
- **BoardUI** (`src/components/base/`): botão, input, select, switch, checkbox, tabs, modal, drawer, toast, chip… Tela nova usa esses; faltou → `npx boardui@latest add -y <nome>` (alias `@/`). Avisos = `useToast`.
- **Cor só por token**: `var(--color-neutral-500)`, `var(--color-accent-700)`, `text-accent-700`… Nunca hex/`hsl()` soltos. Transparência: `color-mix(in srgb, X N%, transparent)`. Exceção (cor literal): recharts, SVG/canvas, Leaflet, PDF — lista `LITERAL` em `scripts/boardui-cores.mjs` (`node scripts/boardui-cores.mjs .` converte).
- Verde principal = rampa `accent-*` (emerald; `--color-primary` = accent-700). Fonte Inter. Cards `card` / `--radius-card`, fundo `neutral-50`, topo `gradient-hero`. Cultura usa `cultura.cor` + `<IconeCultura id>` (nunca emoji; em texto puro, só o nome).
- Cores de significado já usadas (manter): fresco/in natura `accent-600`, polpa `orange-500`; fases — 1º ano `orange-500`, crescendo `blue-500`, plena `accent-600`, colheita do ciclo `purple-500`. Categorias de despesa: cor fixa em `components/dinheiro/despesas/cores.js` (Insumos `accent-600`, Máquinas `indigo-500`, Mão de Obra `amber-500`…) — a mesma em todos os gráficos.
- **Pele BoardUI** (fim de `src/index.css`, com `!important`) reveste JSX antigo: se um estilo "não muda", conferir ali. Sem CAIXA ALTA, pesos 600, ícones 1.75. O input/textarea interno dos campos BoardUI (`border-0 bg-transparent`) é excluído da regra de campos — não reestilize esse input, a moldura é o wrapper.
- Ícones: lucide-react no código existente (AGENTS.md cita remixicon para componentes BoardUI novos).
- Trocou de ramo/pacotes → reiniciar o dev server (CSS velho).

## Comportamento
- **Mobile-first, poucos cliques.** Barra: Início · Agenda · [Anotar] · Estoque · Mais. Lote: painel (`PainelLote`) com caminho da planta e 4 botões — O que fiz · Colheita · Dinheiro · O lote; ações raras no `MenuLote`. Cartão que é botão grande: classe `card tecla-cartao`. Agenda: `AgendaLista` (o que falta fazer) e `AgendaMes` (Ver o mês); tarefa/parcela = `agenda/ItemAgenda`. Mais: quatro botões (Propriedades · Dinheiro · Planejar · Ajustes). Propriedade: mapa do sítio, lotes, e Pessoas · Compras divididas · Lugar (`src/components/propriedade/`). Planejar: três perguntas (`src/components/planejar/`; escolha em botões = `Escolha`, número = `CampoNumero`, em `pecas.jsx`). Função nova entra no Anotar, no Início ou em Mais — não criar botão/seção sem combinar. Abrir o Anotar: `useAnotar().anotar({...})`.
- **Modal**: `createPortal` + `z-[70]` (barra inferior é `z-50`).
- **Rolagem só no `<main>`**: `html/body/#root` com `height:100%` e `overflow:hidden`; contêiner `height:100%` (nunca `100dvh`); sem `scrollIntoView` em campo. Respeitar `env(safe-area-inset-*)`.
- **Offline-safe**: gravações por `lib/outbox.js`; localStorage só via `lib/safeStorage.js`; tela não pode quebrar sem rede.
- Guardas numéricas com `Number.isFinite` (não `!= null`); datas de hoje com `hojeLocalISO()`; effects que recarregam por id com flag `cancel`.
- Seções secundárias começam recolhidas quando a tela é longa ("Mais detalhes").
- Campo de texto novo: `components/Campo.jsx` (rótulo, 16 px, 48 px, olho na senha); resultado de uma ação: `components/Recado.jsx`.
- Tela, seção ou janela nova precisa fechar no botão voltar do celular: `hooks/useVoltar.js` (o `JanelaBaixo` já faz).
- Animação (Campo vivo): molas e tempos só de `lib/movimento.js`; peças de `components/movimento/` (`Pressable tecla` na ação principal, `ListaItem`, `JanelaBaixo`, `NumeroAnimado`). Recolher = `components/inicio/Recolher`; linha de resumo = `components/inicio/LinhaInicio`. Seletor com pílula `layoutId`. Respeitar menos movimento. Ação principal com relevo, mas discreta no tamanho.
- Linguagem de produtor em pt-BR; números pt-BR.

## Testar no navegador (harness)
1. Inserir em `src/main.jsx` após a linha 7: `if (new URLSearchParams(location.search).has('harness')) await import('./__harness.jsx');`
2. `preview_start` nome `oryagro-dev` (porta 5199) → `http://localhost:5199/?harness`. Fixtures em `src/__harness_fixtures.json` (backup antes de mexer; restaurar depois).
3. Ver em `resize_window` mobile; checkbox/campos que o mobile esconde → 800×900. Esperar entre cliques em lote.
4. Console sem erros; screenshot como prova; viewport de volta a desktop.
5. **Remover o harness antes do commit** (`git checkout -- src/main.jsx`; nunca adicionar `src/__harness*`). Dizer o que não pôde ser testado (dados reais com login).

## Manutenção
**Mudou o padrão visual** (token, cor de significado, componente base, z-index, regra de rolagem, animação padrão, passo do harness) → **atualize esta skill, o CLAUDE.md §8 e, se for regra BoardUI, o AGENTS.md no mesmo commit**.
