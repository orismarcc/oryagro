# Campo vivo — etapa 1: base de movimento, atalho visual e logo nova

Data: 23/12/2026 · Aprovado pelo usuário na conversa (direção A "Campo vivo", conceito de logo 3 "Semente de lotes", caminho "sistema próprio + atalho").

## Objetivo

Dar ao OryAgro um acabamento de excelência, com movimento em tudo, sem perder a facilidade para quem é leigo. Esta etapa cria a **base** (regras de movimento, peças reutilizáveis, atalho de CSS que muda o app inteiro já na primeira publicação) e troca a **logo/ícones**. As telas remodeladas vêm depois, cada uma num ciclo próprio, nesta ordem: Início → Anotar → Lotes/Lote → Estoque → Dinheiro → demais.

## Direção visual "Campo vivo"

- Cards brancos macios com profundidade verde suave (sombra em duas camadas, tom accent).
- Botão principal = **tecla**: verde com "base" mais escura embaixo (`0 4px 0 accent-900`); ao tocar afunda 3 px e a base some; ao soltar volta com mola.
- Todo botão cede um pouco ao toque (escala ~0,96) e volta com mola.
- Cor da marca: verde (rampa `accent-*` existente). Nada de efeitos pesados (brilho, partícula, blur animado).

## Regras de movimento — `src/lib/movimento.js`

Fonte única; nenhum componente define mola "na mão".

| Nome | Uso | Valor |
|---|---|---|
| `MOLA.toque` | botões, cards ao tocar | spring stiffness 600, damping 32 |
| `MOLA.entrada` | conteúdo entrando | spring stiffness 260, damping 28 |
| `MOLA.janela` | janelas que sobem, troca de tela | spring stiffness 380, damping 38 |
| `DUR` | `rapida` 0,15 s · `media` 0,25 s · `lenta` 0,4 s | |
| `ESCALONAR` | atraso entre itens de lista | 0,04 s, no máximo 8 itens animados (o 9º em diante entra junto com o 8º) |

Funções puras exportadas (testadas):
- `atrasoItem(indice)` → segundos, limitado a 8 itens.
- `direcaoTela(de, para, ordem)` → `1`, `-1` ou `0`: entre abas segue a ordem da barra; entrar em tela interna = 1; voltar para aba = −1.
- `deveFecharArrasto(deslocY, velY)` → fecha a folha se arrastou >120 px ou soltou rápido (>600 px/s).
- `variantesEntrada(reduzir)` → variantes framer-motion; com `reduzir` só opacidade.

Desempenho: só animar `transform` e `opacity`. Sombras que mudam são uma camada (`::after` ou span) cuja opacidade anima. **Menos movimento** (`prefers-reduced-motion` / `useReducedMotion`): sem deslocamento nem escala, só esmaecer curto.

## Peças — `src/components/movimento/`

Cada uma em um arquivo, JS + framer-motion, textos em português, export default.

- **`Pressable`** — `motion.button` com `whileTap` (escala 0,96, `MOLA.toque`). Prop `tecla` liga o visual de tecla (base verde que some ao afundar). Vibra 8 ms via `navigator.vibrate` quando existir e o usuário não pediu menos movimento. Garante altura mínima de 48 px quando `tamanho="grande"` (padrão para ações principais). Repassa `disabled`, `type`, `aria-*`.
- **`CardVivo`** — `motion.div` com classe `card card-vivo`; se receber `onClick` vira interativo (role button, teclado Enter/Espaço, cede 0,98 ao toque).
- **`ListaEscalonada`** + **`ListaItem`** — container com `staggerChildren` via `atrasoItem`; itens entram subindo 8 px com `MOLA.entrada`.
- **`Revelar`** — bloco que entra quando aparece na tela (`whileInView`, `once: true`, margem −40 px).
- **`TelaTransicao`** — usada no `App.jsx` no lugar do `motion.div` atual dentro do `AnimatePresence`: desliza 24 px para o lado de `direcaoTela` + opacidade; telas internas (lote, cultura, propriedade) entram da direita e voltam pela esquerda.
- **`JanelaBaixo`** — folha que sobe de baixo, fundo escurecido, alça de arrasto, fecha arrastando >120 px ou rápido para baixo, respeita safe-area e fica **acima da barra inferior** (z-index maior que o da nav — armadilha conhecida). Nesta etapa só é criada e testada no harness; a troca das janelas existentes (Anotar etc.) entra nas etapas das telas.
- **`NumeroAnimado`** — movido de `dinheiro/projecoes/` para `movimento/`; o arquivo antigo passa a reexportar o novo (nenhum import quebra).

## Atalho imediato — "Pele Campo vivo" (fim de `src/index.css`)

Bloco próprio, comentado, depois da Pele BoardUI:
- `.card`, `.card-elevated`, `.card-interactive` (≈92 usos): sombra verde em duas camadas (`--shadow-vivo`), borda mais suave.
- Botão principal (`.bg-button-primary` e os `button[style*="background: var(--color-accent-700)"]` já cobertos pela Pele BoardUI): base de tecla `0 4px 0 var(--color-accent-900)`; `:active` → `translateY(3px)` e base `0 1px 0`.
- Todo `button:not(:disabled):active` → `scale(.97)` com transição em curva de mola (`cubic-bezier(.34,1.56,.64,1)`), exceto quem já é `motion` (marcado com `data-mov`, que o `Pressable` põe).
- `@media (prefers-reduced-motion: reduce)`: sem transform; só cor.
- Barra inferior: botão Anotar central ganha a base de tecla; pílula da aba ativa usa `MOLA.toque`.

## Logo "Semente de lotes"

- **Desenho mestre** `public/logo.svg` (viewBox 120×120): semente/gota; dentro, três talhões — topo `accent` claro (#97C459 → token mais próximo da rampa), baixo-esquerda verde médio, baixo-direita verde escuro — separados por curvas claras finas. Refinar: curvas suaves, divisões a ≥ 6 % da largura para ler em 16 px; versão "sem divisões finas" não é necessária se o teste em 16 px passar.
- **`Logo.jsx`** passa a desenhar o SVG inline (sem PNG). Props atuais mantidas (`size`, `className`, `style`, `alt`) + `animada` (talhões encaixam um a um com `MOLA.entrada`; sem animação em menos movimento) + `comNome` (palavra "Ory" verde escuro + "Agro" verde médio, Inter 600) — fica disponível para as telas remodeladas; o login mantém o título próprio que já tem.
- **Ícones** gerados por `scripts/gerar-icones.mjs` (devDependency `@resvg/resvg-js`) a partir do SVG mestre: `icon-192.png`, `icon-512.png`, `icon-192-maskable.png`, `icon-512-maskable.png` (fundo branco, semente em 60 % da área — zona segura), `apple-touch-icon.png` (180, fundo branco), `favicon-16.png`, `favicon-32.png`; também `pwa-icon-source.png`. Mesmos nomes de arquivo → manifest e `index.html` não mudam.
- **Abertura**: os dois carregamentos do `App.jsx` (hoje spinners `Loader2`) e a tela de login usam `<Logo animada />`.

## Fora desta etapa

Remodelar telas, trocar janelas existentes por `JanelaBaixo`, estados vazios ilustrados, mudanças de texto. Ficam para as etapas por tela.

## Verificação

- `npm test` (novos testes de `movimento.js`), `npx eslint .` (sem novos `no-unused-vars`), `npm run build`, `npm run schema:check`.
- Harness + navegador do app em 375×812: toque nos botões (tecla afunda e volta), cards com sombra nova, troca de abas desliza no sentido certo, `JanelaBaixo` acima da barra e fechando por arrasto, logo animada no carregamento; repetir com `prefers-reduced-motion` emulado (só esmaecer).
- Ícones: abrir os PNGs gerados e conferir 16 px legível e maskable dentro da zona segura.
- Após publicar: grep no bundle por `card-vivo` e conferir `/icons/icon-192.png` novo em produção. Avisar que o ícone do PWA já instalado pode demorar a trocar (às vezes só reinstalando).

## Riscos

- Pele com `!important` pode brigar com componentes BoardUI → o seletor de `:active` exclui `[data-mov]` e campos.
- Transição de tela com deslocamento pode causar rolagem horizontal → `overflowX: hidden` já existe no `main`; manter.
- Celulares fracos → só transform/opacity, até 8 itens escalonados.
