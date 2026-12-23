# Campo vivo — etapa 1 (base de movimento, atalho visual, logo) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar o sistema de movimento "Campo vivo" do OryAgro (regras + peças), aplicar um atalho de CSS que muda o app inteiro, e trocar logo/ícones pela "Semente de lotes".

**Architecture:** Regras puras e testadas em `src/lib/movimento.js`; peças React finas sobre framer-motion em `src/components/movimento/`; bloco "Pele Campo vivo" no fim de `src/index.css` para o JSX antigo; logo SVG mestre em `public/logo.svg`, desenhada inline por `Logo.jsx` e convertida em PNGs por script.

**Tech Stack:** React 19, Vite 6, Tailwind 4, framer-motion, vitest, `@resvg/resvg-js` (novo, devDependency).

Especificação: `docs/plans/2026-12-23-campo-vivo-base-design.md`.

**Regras do projeto (valem para todas as tarefas):**
- Diretório do projeto: `C:\Users\Orismar\Documents\Agricultura\oryagro`.
- **Não commitar** sem pedido do usuário (CLAUDE.md). As tarefas terminam em "verificar", não em commit.
- Nunca tocar/commitar `src/__harness.jsx`, `src/__harness_fixtures.json` nem a linha do harness em `src/main.jsx`.
- Textos de UI e comentários em português. Cores sempre por token (`var(--color-…)`), exceto o desenho da logo (ativo de marca).

---

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/lib/movimento.js` | criar | molas, durações, `atrasoItem`, `direcaoTela`, `variantesEntrada`, `deveFecharArrasto` |
| `src/lib/movimento.test.js` | criar | testes das funções puras |
| `src/components/movimento/Pressable.jsx` | criar | botão palpável (tecla opcional, vibração) |
| `src/components/movimento/CardVivo.jsx` | criar | card com profundidade que cede ao toque |
| `src/components/movimento/ListaEscalonada.jsx` | criar | `ListaEscalonada` + `ListaItem` |
| `src/components/movimento/Revelar.jsx` | criar | entra ao aparecer na tela |
| `src/components/movimento/TelaTransicao.jsx` | criar | troca de telas com direção |
| `src/components/movimento/JanelaBaixo.jsx` | criar | folha que sobe de baixo e fecha arrastando |
| `src/components/movimento/NumeroAnimado.jsx` | criar (mover) | número que conta |
| `src/components/dinheiro/projecoes/NumeroAnimado.jsx` | modificar | reexporta o novo |
| `src/index.css` | modificar (fim) | Pele Campo vivo |
| `src/App.jsx` | modificar | TelaTransicao, direção, Anotar como tecla, logo no carregamento |
| `public/logo.svg` | criar | desenho mestre |
| `src/components/Logo.jsx` | reescrever | SVG inline, `animada`, `comNome` |
| `scripts/gerar-icones.mjs` | criar | PNGs a partir do SVG |
| `public/icons/*.png`, `public/pwa-icon-source.png` | regenerar | ícones |
| `src/components/LoginPage.jsx` | modificar | logo animada |
| `CLAUDE.md` §8 | modificar | documentar Campo vivo |

---

### Task 1: Regras de movimento (TDD)

**Files:**
- Create: `src/lib/movimento.js`
- Test: `src/lib/movimento.test.js`

- [ ] **Step 1: Escrever o teste que falha**

```js
// src/lib/movimento.test.js
import { describe, it, expect } from 'vitest';
import {
  MOLA, DUR, ESCALONAR, ORDEM_ABAS,
  atrasoItem, direcaoTela, variantesEntrada, deveFecharArrasto,
} from './movimento';

describe('movimento — constantes', () => {
  it('molas são springs com rigidez e amortecimento', () => {
    for (const m of [MOLA.toque, MOLA.entrada, MOLA.janela]) {
      expect(m.type).toBe('spring');
      expect(m.stiffness).toBeGreaterThan(0);
      expect(m.damping).toBeGreaterThan(0);
    }
    expect(DUR.rapida).toBeLessThan(DUR.media);
    expect(DUR.media).toBeLessThan(DUR.lenta);
    expect(ESCALONAR.maxItens).toBe(8);
    expect(ORDEM_ABAS).toEqual(['dashboard', 'calendario', 'estoque', 'mais']);
  });
});

describe('atrasoItem', () => {
  it('cresce 0,04 s por item', () => {
    expect(atrasoItem(0)).toBe(0);
    expect(atrasoItem(1)).toBe(0.04);
    expect(atrasoItem(3)).toBe(0.12);
  });
  it('para no 8º item (índice 7)', () => {
    expect(atrasoItem(7)).toBe(0.28);
    expect(atrasoItem(20)).toBe(0.28);
  });
  it('trata índice inválido como 0', () => {
    expect(atrasoItem(-3)).toBe(0);
    expect(atrasoItem(NaN)).toBe(0);
    expect(atrasoItem(undefined)).toBe(0);
  });
});

describe('direcaoTela', () => {
  it('entre abas segue a ordem da barra', () => {
    expect(direcaoTela('dashboard', 'estoque')).toBe(1);
    expect(direcaoTela('mais', 'calendario')).toBe(-1);
    expect(direcaoTela('estoque', 'estoque')).toBe(0);
  });
  it('entrar numa tela interna vem da direita', () => {
    expect(direcaoTela('dashboard', 'lote')).toBe(1);
    expect(direcaoTela('lote', 'cultura')).toBe(1);
  });
  it('voltar de tela interna para aba vem da esquerda', () => {
    expect(direcaoTela('lote', 'dashboard')).toBe(-1);
  });
});

describe('variantesEntrada', () => {
  it('normal: sobe 8 px e usa a mola de entrada com atraso do item', () => {
    const v = variantesEntrada(false);
    expect(v.oculto).toEqual({ opacity: 0, y: 8 });
    const vis = v.visivel(20);
    expect(vis.opacity).toBe(1);
    expect(vis.y).toBe(0);
    expect(vis.transition.delay).toBe(0.28);
    expect(vis.transition.type).toBe('spring');
  });
  it('menos movimento: só opacidade, sem atraso', () => {
    const v = variantesEntrada(true);
    expect(v.oculto).toEqual({ opacity: 0 });
    const vis = v.visivel(5);
    expect(vis).not.toHaveProperty('y');
    expect(vis.transition.delay).toBe(0);
  });
});

describe('deveFecharArrasto', () => {
  it('fecha ao arrastar mais de 120 px ou rápido para baixo', () => {
    expect(deveFecharArrasto(121, 0)).toBe(true);
    expect(deveFecharArrasto(30, 700)).toBe(true);
    expect(deveFecharArrasto(80, 200)).toBe(false);
    expect(deveFecharArrasto(-200, -900)).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/movimento.test.js`
Expected: FAIL — "Failed to resolve import ./movimento".

- [ ] **Step 3: Implementar**

```js
// src/lib/movimento.js
/**
 * Regras de movimento "Campo vivo" — fonte única de molas e tempos do app.
 * Nenhum componente define mola "na mão": importe daqui.
 */

export const MOLA = {
  toque:   { type: 'spring', stiffness: 600, damping: 32 },
  entrada: { type: 'spring', stiffness: 260, damping: 28 },
  janela:  { type: 'spring', stiffness: 380, damping: 38 },
};

export const DUR = { rapida: 0.15, media: 0.25, lenta: 0.4 };

export const ESCALONAR = { passo: 0.04, maxItens: 8 };

/** Ordem das abas da barra inferior (o botão Anotar não é tela). */
export const ORDEM_ABAS = ['dashboard', 'calendario', 'estoque', 'mais'];

/** Atraso de entrada do item `indice` numa lista (para no 8º item). */
export function atrasoItem(indice) {
  const i = Number.isFinite(indice) && indice > 0 ? Math.floor(indice) : 0;
  const limitado = Math.min(i, ESCALONAR.maxItens - 1);
  return Math.round(limitado * ESCALONAR.passo * 1000) / 1000;
}

/**
 * Sentido da troca de tela: 1 = nova tela vem da direita, -1 = da esquerda, 0 = mesma.
 * Entre abas segue a ordem da barra; entrar em tela interna = 1; voltar para aba = -1.
 */
export function direcaoTela(de, para, ordem = ORDEM_ABAS) {
  if (de === para) return 0;
  const a = ordem.indexOf(de);
  const b = ordem.indexOf(para);
  if (a >= 0 && b >= 0) return b > a ? 1 : -1;
  if (b < 0) return 1;
  return -1;
}

/** Variantes framer-motion para conteúdo que entra ("oculto" → "visivel"). */
export function variantesEntrada(reduzir) {
  if (reduzir) {
    return {
      oculto: { opacity: 0 },
      visivel: () => ({ opacity: 1, transition: { duration: DUR.rapida, delay: 0 } }),
    };
  }
  return {
    oculto: { opacity: 0, y: 8 },
    visivel: (i = 0) => ({ opacity: 1, y: 0, transition: { ...MOLA.entrada, delay: atrasoItem(i) } }),
  };
}

/** A folha de baixo fecha se foi arrastada >120 px ou solta rápido (>600 px/s) para baixo. */
export function deveFecharArrasto(deslocY, velY) {
  return deslocY > 120 || velY > 600;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/movimento.test.js`
Expected: PASS (todos os testes).

---

### Task 2: NumeroAnimado vai para `movimento/`

**Files:**
- Create: `src/components/movimento/NumeroAnimado.jsx`
- Modify: `src/components/dinheiro/projecoes/NumeroAnimado.jsx` (arquivo inteiro)

- [ ] **Step 1: Criar o novo arquivo** com o conteúdo idêntico ao atual:

```jsx
// src/components/movimento/NumeroAnimado.jsx
import React, { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

/**
 * Número que "conta" até o valor (efeito de contagem), reanimando a cada
 * mudança. `formatar` recebe o número e devolve o texto.
 */
export default function NumeroAnimado({ valor, formatar = (v) => String(Math.round(v)), duracao = 0.9, className, style }) {
  const ref = useRef(null);
  const anterior = useRef(0);
  const reduzir = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const alvo = Number.isFinite(valor) ? valor : 0;
    if (reduzir) {
      el.textContent = formatar(alvo);
      anterior.current = alvo;
      return undefined;
    }
    const ctrl = animate(anterior.current, alvo, {
      duration: duracao,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { el.textContent = formatar(v); },
    });
    anterior.current = alvo;
    return () => ctrl.stop();
  }, [valor, formatar, duracao, reduzir]);

  return <span ref={ref} className={className} style={style}>{formatar(Number.isFinite(valor) ? valor : 0)}</span>;
}
```

- [ ] **Step 2: Trocar o antigo por reexportação**

```jsx
// src/components/dinheiro/projecoes/NumeroAnimado.jsx
// Movido para components/movimento (Campo vivo, dez/2026). Mantido para não quebrar imports.
export { default } from '../../movimento/NumeroAnimado';
```

- [ ] **Step 3: Verificar** — `npm run build` → sem erro de import.

---

### Task 3: Pressable e CardVivo

**Files:**
- Create: `src/components/movimento/Pressable.jsx`
- Create: `src/components/movimento/CardVivo.jsx`

- [ ] **Step 1: Pressable**

```jsx
// src/components/movimento/Pressable.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../../lib/movimento';

/**
 * Botão "palpável" do Campo vivo: cede ao toque e volta com mola.
 * `tecla` = visual de tecla (base verde que some ao afundar; CSS `.tecla-vivo`).
 * `tamanho="grande"` garante 48 px de altura (ações principais).
 * Vibra 8 ms no toque quando o aparelho permite e não pediu menos movimento.
 */
export default function Pressable({
  tecla = false, tamanho = 'normal', className = '', onClick, disabled, type = 'button', children, ...resto
}) {
  const reduzir = useReducedMotion();

  const tocar = (e) => {
    if (!reduzir && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(8); } catch { /* aparelho sem vibração */ }
    }
    onClick?.(e);
  };

  const apertado = disabled || reduzir ? undefined : (tecla ? { y: 3 } : { scale: 0.96 });
  const classes = [tecla ? 'tecla-vivo' : '', tamanho === 'grande' ? 'min-h-12' : '', className]
    .filter(Boolean).join(' ');

  return (
    <motion.button
      type={type}
      data-mov=""
      disabled={disabled}
      onClick={tocar}
      whileTap={apertado}
      transition={MOLA.toque}
      className={classes}
      {...resto}
    >
      {children}
    </motion.button>
  );
}
```

- [ ] **Step 2: CardVivo**

```jsx
// src/components/movimento/CardVivo.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../../lib/movimento';

/**
 * Card do Campo vivo (sombra verde em duas camadas — `.card-vivo` no index.css).
 * Com `onClick` vira interativo: role button, Enter/Espaço, cede 0,98 ao toque.
 */
export default function CardVivo({ onClick, className = '', children, ...resto }) {
  const reduzir = useReducedMotion();
  const interativo = typeof onClick === 'function';
  const teclado = interativo
    ? {
        role: 'button',
        tabIndex: 0,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); }
        },
      }
    : {};

  return (
    <motion.div
      data-mov=""
      className={`card card-vivo ${interativo ? 'cursor-pointer' : ''} ${className}`}
      onClick={onClick}
      whileTap={interativo && !reduzir ? { scale: 0.98 } : undefined}
      transition={MOLA.toque}
      {...teclado}
      {...resto}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 3: Verificar** — `npx eslint src/components/movimento` → 0 erros.

---

### Task 4: ListaEscalonada, Revelar, TelaTransicao

**Files:**
- Create: `src/components/movimento/ListaEscalonada.jsx`
- Create: `src/components/movimento/Revelar.jsx`
- Create: `src/components/movimento/TelaTransicao.jsx`

- [ ] **Step 1: ListaEscalonada**

```jsx
// src/components/movimento/ListaEscalonada.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { variantesEntrada } from '../../lib/movimento';

/** Lista cujos itens entram em sequência. Use `<ListaItem indice={i}>` dentro. */
export default function ListaEscalonada({ className = '', children, ...resto }) {
  return (
    <motion.div className={className} initial="oculto" animate="visivel" {...resto}>
      {children}
    </motion.div>
  );
}

export function ListaItem({ indice = 0, className = '', children, ...resto }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div className={className} variants={variantesEntrada(reduzir)} custom={indice} {...resto}>
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 2: Revelar**

```jsx
// src/components/movimento/Revelar.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { variantesEntrada } from '../../lib/movimento';

/** Bloco que entra (sobe e aparece) quando chega na tela — uma vez só. */
export default function Revelar({ className = '', children, ...resto }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={variantesEntrada(reduzir)}
      initial="oculto"
      whileInView="visivel"
      viewport={{ once: true, margin: '-40px' }}
      {...resto}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 3: TelaTransicao**

```jsx
// src/components/movimento/TelaTransicao.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA, DUR } from '../../lib/movimento';

const DESLOCA = 24;

const variantes = {
  entra: (d) => ({ opacity: 0, x: d * DESLOCA }),
  centro: { opacity: 1, x: 0 },
  sai: (d) => ({ opacity: 0, x: d * -DESLOCA }),
};
const variantesSimples = { entra: { opacity: 0 }, centro: { opacity: 1 }, sai: { opacity: 0 } };

/**
 * Troca de tela com direção (1 = nova vem da direita, -1 = da esquerda).
 * Usar dentro de `<AnimatePresence mode="wait" custom={direcao}>` com `key` própria.
 */
export default function TelaTransicao({ direcao = 0, children }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div
      custom={direcao}
      variants={reduzir ? variantesSimples : variantes}
      initial="entra"
      animate="centro"
      exit="sai"
      transition={reduzir ? { duration: DUR.rapida } : { x: MOLA.janela, opacity: { duration: DUR.media } }}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 4: Verificar** — `npx eslint src/components/movimento` → 0 erros.

---

### Task 5: JanelaBaixo

**Files:**
- Create: `src/components/movimento/JanelaBaixo.jsx`

- [ ] **Step 1: Implementar**

```jsx
// src/components/movimento/JanelaBaixo.jsx
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion';
import { MOLA, DUR, deveFecharArrasto } from '../../lib/movimento';

/**
 * Folha que sobe de baixo (acima da barra inferior: z 100 > nav z 50).
 * Fecha tocando fora, com Esc, ou arrastando a alça para baixo.
 */
export default function JanelaBaixo({ aberta, onFechar, titulo, children }) {
  const reduzir = useReducedMotion();
  const arrasto = useDragControls();

  useEffect(() => {
    if (!aberta) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') onFechar?.(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aberta, onFechar]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {aberta && (
        <>
          <motion.div
            key="fundo"
            className="fixed inset-0 z-[90] bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DUR.media }}
            onClick={onFechar}
          />
          <motion.div
            key="folha"
            role="dialog"
            aria-modal="true"
            aria-label={titulo}
            className="fixed inset-x-0 bottom-0 z-[100] mx-auto max-w-xl rounded-t-[28px] bg-background-primary-default shadow-xl"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)', maxHeight: '90dvh', overflowY: 'auto' }}
            initial={reduzir ? { opacity: 0 } : { y: '100%' }}
            animate={reduzir ? { opacity: 1 } : { y: 0 }}
            exit={reduzir ? { opacity: 0 } : { y: '100%' }}
            transition={reduzir ? { duration: DUR.rapida } : MOLA.janela}
            drag={reduzir ? false : 'y'}
            dragControls={arrasto}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (deveFecharArrasto(info.offset.y, info.velocity.y)) onFechar?.(); }}
          >
            <div
              className="flex justify-center pt-3 pb-2 cursor-grab touch-none"
              onPointerDown={(e) => arrasto.start(e)}
              aria-hidden="true"
            >
              <span className="h-1.5 w-10 rounded-full bg-border-button-default" />
            </div>
            {titulo && <h2 className="px-5 pb-2 text-lg font-semibold text-text-primary">{titulo}</h2>}
            <div className="px-5">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
```

- [ ] **Step 2: Verificar** — `npx eslint src/components/movimento` → 0 erros; `npm run build` OK.

---

### Task 6: Pele Campo vivo (atalho de CSS)

**Files:**
- Modify: `src/index.css` (acrescentar no FIM, depois do bloco `.mix-range`)

- [ ] **Step 1: Acrescentar o bloco**

```css
/* ══════════════════════════════════════════════════════════════════════════
   PELE CAMPO VIVO (dez/2026) — direção visual aprovada: cards macios com
   profundidade verde, botão principal = tecla que afunda, todo botão cede ao
   toque e volta com mola. Vem DEPOIS da Pele BoardUI de propósito (mesma
   especificidade → esta vence). Peças `movimento/*` levam `data-mov` e ficam
   fora das regras de :active (o framer-motion já anima).
   ══════════════════════════════════════════════════════════════════════════ */
:root {
  --mola-css: cubic-bezier(0.34, 1.56, 0.64, 1);
  --shadow-vivo:
    0 1px 2px color-mix(in srgb, var(--color-neutral-900) 6%, transparent),
    0 8px 20px -6px color-mix(in srgb, var(--color-accent-800) 14%, transparent);
  --shadow-vivo-alto:
    0 2px 4px color-mix(in srgb, var(--color-neutral-900) 8%, transparent),
    0 14px 28px -8px color-mix(in srgb, var(--color-accent-800) 20%, transparent);
  --tecla-base: 0 4px 0 var(--color-accent-900), inset 0 1px 0 rgb(255 255 255 / 0.18);
  --tecla-base-apertada: 0 1px 0 var(--color-accent-900), inset 0 1px 0 rgb(255 255 255 / 0.18);
}

/* Cards: sombra verde em duas camadas, borda mais suave */
.card, .card-elevated, .card-interactive, .card-vivo {
  box-shadow: var(--shadow-vivo);
  border-color: color-mix(in srgb, var(--color-border-button-default) 70%, transparent);
}
.card-interactive, .card-vivo {
  transition: transform 0.35s var(--mola-css), box-shadow 0.25s ease, border-color 0.2s ease;
}
.card-interactive:hover, .card-vivo[role="button"]:hover { box-shadow: var(--shadow-vivo-alto); }
.card-interactive:active { transform: scale(0.98); }

/* Botão principal = tecla */
.bg-button-primary,
.tecla-vivo,
button[style*="background: var(--color-accent-700)"],
a[style*="background: var(--color-accent-700)"] {
  box-shadow: var(--tecla-base) !important;
  transition: transform 0.3s var(--mola-css), box-shadow 0.12s ease, opacity 0.15s ease;
}
.bg-button-primary:not(:disabled):active,
.tecla-vivo:not(:disabled):active,
button[style*="background: var(--color-accent-700)"]:not(:disabled):active,
a[style*="background: var(--color-accent-700)"]:active {
  box-shadow: var(--tecla-base-apertada) !important;
}
/* o framer-motion move a tecla `data-mov`; nas antigas o CSS afunda */
.bg-button-primary:not([data-mov]):not(:disabled):active,
button[style*="background: var(--color-accent-700)"]:not([data-mov]):not(:disabled):active,
a[style*="background: var(--color-accent-700)"]:not([data-mov]):active {
  transform: translateY(3px);
}
.bg-button-primary:disabled, .tecla-vivo:disabled { box-shadow: none !important; }

/* Todo botão comum cede um pouco ao toque e volta com mola */
button:not([data-mov]):not(:disabled):not(.bg-button-primary):not([style*="background: var(--color-accent-700)"]) {
  transition: transform 0.3s var(--mola-css), background-color 0.15s ease, color 0.15s ease,
    border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
}
button:not([data-mov]):not(:disabled):not(.bg-button-primary):not([style*="background: var(--color-accent-700)"]):active {
  transform: scale(0.97);
}

/* Menos movimento: sem deslocar nem encolher */
@media (prefers-reduced-motion: reduce) {
  button, a, .card-interactive, .card-vivo, .tecla-vivo { transition: background-color 0.15s ease, color 0.15s ease !important; }
  button:active, a:active, .card-interactive:active, .tecla-vivo:active { transform: none !important; }
}
```

- [ ] **Step 2: Verificar** — `npm run build` OK.

---

### Task 7: App.jsx — transição com direção, Anotar como tecla, logo no carregamento

**Files:**
- Modify: `src/App.jsx` (imports; linhas ~35-45 fallback; ~344-360 AnimatePresence; ~435-449 fim do motion.div; BarraInferior ~512-525 botão Anotar e pílula)

Depende das Tasks 1, 3, 4 e 9 (Logo). Se a Task 9 ainda não foi feita, fazer esta por último.

- [ ] **Step 1: Imports** — na linha 30 tirar `Loader2` (só usado nos dois carregamentos que vão virar logo) e acrescentar:

```js
import { Home, CalendarDays, Package2, LayoutGrid, Plus, ArrowLeft } from 'lucide-react';
import Logo from './components/Logo';
import TelaTransicao from './components/movimento/TelaTransicao';
import Pressable from './components/movimento/Pressable';
import { MOLA, direcaoTela } from './lib/movimento';
```

Conferir com `grep -n "Loader2\|ArrowLeft" src/App.jsx`: se `Loader2` aparecer em outro lugar além das linhas ~41 e ~359, manter no import.

- [ ] **Step 2: Carregamentos** — trocar os dois `<Loader2 size={28} className="animate-spin" … />` (linhas ~41 e ~359) por:

```jsx
<Logo size={56} animada />
```

- [ ] **Step 3: Direção da troca** — dentro do componente que tem `mainView` (logo depois da declaração de `mainView`/`setMainView`), acrescentar o padrão React de "valor da renderização anterior":

```js
  // Sentido da transição entre telas (Campo vivo)
  const [telaAnterior, setTelaAnterior] = useState(mainView);
  const [direcao, setDirecao] = useState(0);
  if (telaAnterior !== mainView) {
    setTelaAnterior(mainView);
    setDirecao(direcaoTela(telaAnterior, mainView));
  }
```

- [ ] **Step 4: Trocar o wrapper animado** — o bloco

```jsx
          <AnimatePresence mode="wait">
            <motion.div
              key={ …expressão atual da chave… }
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
```

vira (mantendo a MESMA expressão da `key`):

```jsx
          <AnimatePresence mode="wait" custom={direcao}>
            <TelaTransicao
              key={
                mainView === 'cultura'        ? `cultura-${culturaId}-${culturaTab}` :
                mainView === 'lote'           ? `lote-${selectedLote?.id}` :
                mainView === 'propriedade'    ? `propriedade-${selectedPropriedade?.id}` :
                mainView
              }
              direcao={direcao}
            >
```

e o `</motion.div>` correspondente (logo antes de `</AnimatePresence>`) vira `</TelaTransicao>`.

- [ ] **Step 5: Botão Anotar da barra** — trocar o `motion.button` do Anotar por:

```jsx
                <div key="anotar" className="flex-1 flex justify-center">
                  <div className="-mt-6 rounded-[20px] p-1 bg-background-primary-default">
                    <Pressable
                      tecla
                      onClick={() => anotar()}
                      aria-label="Anotar"
                      className="bg-button-primary w-[56px] h-[56px] rounded-2xl flex flex-col items-center justify-center text-text-white"
                    >
                      <Plus size={22} strokeWidth={2.2} />
                      <span className="text-[9.5px] font-medium -mt-0.5">Anotar</span>
                    </Pressable>
                  </div>
                </div>
```

(o anel branco `ring-4` saiu porque a sombra de tecla usa `box-shadow`; a moldura branca agora é a `div` com `p-1`.)

- [ ] **Step 6: Pílula da aba ativa** — `transition={{ type: 'spring', stiffness: 400, damping: 30 }}` → `transition={MOLA.toque}`.

- [ ] **Step 7: Verificar** — `grep -n "motion\." src/App.jsx` ainda mostra o `motion.span` da pílula (então o import `motion` continua usado); `npx eslint src/App.jsx` sem `no-unused-vars`; `npm run build` OK.

---

### Task 8: Desenho mestre da logo

**Files:**
- Create: `public/logo.svg`

- [ ] **Step 1: Criar o SVG** (três talhões separados por curvas claras; ids com prefixo `oa-` para não colidir; o script da Task 10 lê este arquivo):

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <defs>
    <clipPath id="oa-semente">
      <path d="M60 6 C60 6 101 49 101 76 A41 41 0 0 1 19 76 C19 49 60 6 60 6 Z"/>
    </clipPath>
  </defs>
  <g clip-path="url(#oa-semente)">
    <rect x="0" y="0" width="120" height="70" fill="#97C459"/>
    <rect x="0" y="62" width="64" height="62" fill="#1D9E75"/>
    <rect x="60" y="62" width="62" height="62" fill="#0F6E56"/>
    <path d="M12 71 C38 58 80 76 108 60" fill="none" stroke="#EAF3DE" stroke-width="7" stroke-linecap="round"/>
    <path d="M62 67 C57 88 66 104 60 122" fill="none" stroke="#EAF3DE" stroke-width="7" stroke-linecap="round"/>
  </g>
</svg>
```

- [ ] **Step 2: Conferir visualmente** — abrir `http://localhost:5173/logo.svg` no navegador do app (servidor de dev) e ver a semente com três talhões.

---

### Task 9: Logo.jsx com SVG inline, `animada` e `comNome`

**Files:**
- Modify: `src/components/Logo.jsx` (arquivo inteiro)

- [ ] **Step 1: Reescrever**

```jsx
import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../lib/movimento';

/**
 * Logo OryAgro "Semente de lotes" (dez/2026): uma semente dividida em três
 * talhões — a propriedade dividida em lotes. Mesmo desenho de `public/logo.svg`
 * (ícones PNG gerados por `scripts/gerar-icones.mjs`).
 *
 * @param {object} props
 * @param {number} [props.size=40]
 * @param {boolean} [props.animada=false] talhões encaixam um a um (abertura)
 * @param {boolean} [props.comNome=false] mostra "OryAgro" ao lado
 * @param {string} [props.className]
 * @param {object} [props.style]
 * @param {string} [props.alt='OryAgro']
 */
const SEMENTE = 'M60 6 C60 6 101 49 101 76 A41 41 0 0 1 19 76 C19 49 60 6 60 6 Z';
const TALHOES = [
  { x: 0, y: 0, w: 120, h: 70, cor: '#97C459' },
  { x: 0, y: 62, w: 64, h: 62, cor: '#1D9E75' },
  { x: 60, y: 62, w: 62, h: 62, cor: '#0F6E56' },
];

export default function Logo({ size = 40, animada = false, comNome = false, className = '', style = {}, alt = 'OryAgro' }) {
  const id = useId().replace(/:/g, '');
  const reduzir = useReducedMotion();
  const anima = animada && !reduzir;

  const desenho = (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="img"
      aria-label={alt}
      className={comNome ? 'flex-shrink-0' : `select-none ${className}`}
      style={comNome ? undefined : { display: 'block', ...style }}
    >
      <defs>
        <clipPath id={`oa-semente-${id}`}><path d={SEMENTE} /></clipPath>
      </defs>
      <g clipPath={`url(#oa-semente-${id})`}>
        {TALHOES.map((t, i) => (
          <motion.rect
            key={i}
            x={t.x} y={t.y} width={t.w} height={t.h} fill={t.cor}
            style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }}
            initial={anima ? { scale: 0.4, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={anima ? { ...MOLA.entrada, delay: 0.12 * i } : { duration: 0 }}
          />
        ))}
        <motion.g
          initial={anima ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={anima ? { delay: 0.4, duration: 0.3 } : { duration: 0 }}
        >
          <path d="M12 71 C38 58 80 76 108 60" fill="none" stroke="#EAF3DE" strokeWidth="7" strokeLinecap="round" />
          <path d="M62 67 C57 88 66 104 60 122" fill="none" stroke="#EAF3DE" strokeWidth="7" strokeLinecap="round" />
        </motion.g>
      </g>
    </svg>
  );

  if (!comNome) return desenho;

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`} style={style}>
      {desenho}
      <span className="font-semibold leading-none tracking-tight" style={{ fontSize: Math.round(size * 0.55) }}>
        <span style={{ color: 'var(--color-accent-800)' }}>Ory</span>
        <span style={{ color: 'var(--color-accent-600)' }}>Agro</span>
      </span>
    </span>
  );
}
```

- [ ] **Step 2: Login com logo animada** — em `src/components/LoginPage.jsx` linha ~108:
`<Logo size={32} style={{ borderRadius: 9 }} />` → `<Logo size={32} animada />`.

- [ ] **Step 3: Verificar** — `npx eslint src/components/Logo.jsx src/components/LoginPage.jsx` → 0 erros; `npm run build` OK. Usos em `Dashboard.jsx:163` e `MaisPage.jsx:45` continuam funcionando (mesmas props; `borderRadius` no style é inofensivo).

---

### Task 10: Gerar os ícones PNG

**Files:**
- Create: `scripts/gerar-icones.mjs`
- Modify: `package.json` (devDependency + script)
- Regenerate: `public/icons/*.png`, `public/pwa-icon-source.png`

- [ ] **Step 1: Instalar** — `npm install -D @resvg/resvg-js`

- [ ] **Step 2: Script**

```js
// scripts/gerar-icones.mjs
// Gera os ícones PNG do PWA a partir de public/logo.svg (Campo vivo, dez/2026).
// Uso: npm run icones
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const mestre = readFileSync('public/logo.svg', 'utf8');
const interno = mestre.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

/** Monta um SVG 120×120 com fundo opcional e a logo reduzida a `escala` e centralizada. */
function composto(escala, fundo) {
  const margem = (120 - 120 * escala) / 2;
  const bg = fundo ? `<rect width="120" height="120" fill="${fundo}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${bg}`
    + `<g transform="translate(${margem} ${margem}) scale(${escala})">${interno}</g></svg>`;
}

function png(svg, tamanho, arquivo) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: tamanho } });
  writeFileSync(arquivo, r.render().asPng());
  console.log('ok', arquivo, `${tamanho}px`);
}

const normal = composto(0.92, null);        // transparente, quase cheio
const mascaravel = composto(0.6, '#ffffff'); // zona segura do Android (círculo de 80%)
const apple = composto(0.78, '#ffffff');     // iPhone não aceita transparência

png(normal, 192, 'public/icons/icon-192.png');
png(normal, 512, 'public/icons/icon-512.png');
png(mascaravel, 192, 'public/icons/icon-192-maskable.png');
png(mascaravel, 512, 'public/icons/icon-512-maskable.png');
png(apple, 180, 'public/icons/apple-touch-icon.png');
png(composto(1, null), 32, 'public/icons/favicon-32.png');
png(composto(1, null), 16, 'public/icons/favicon-16.png');
png(normal, 1024, 'public/pwa-icon-source.png');
```

- [ ] **Step 3: Script no package.json** — em `"scripts"` acrescentar `"icones": "node scripts/gerar-icones.mjs",`.

- [ ] **Step 4: Rodar** — `npm run icones`
Expected: 8 linhas `ok public/...`.

- [ ] **Step 5: Conferir** — abrir `public/icons/favicon-16.png`, `icon-192.png` e `icon-512-maskable.png` com a ferramenta Read: 16 px ainda mostra as três cores; maskable tem a semente inteira dentro do círculo central de 80 %.

---

### Task 11: Documentação

**Files:**
- Modify: `CLAUDE.md` §8 Design (acrescentar um item no fim da seção)

- [ ] **Step 1: Acrescentar**

```markdown
- **Campo vivo** (dez/2026, etapa 1 do redesign; spec `docs/plans/2026-12-23-campo-vivo-base-design.md`): molas e tempos SÓ de `src/lib/movimento.js` (`MOLA.toque/entrada/janela`, `DUR`, `atrasoItem`, `direcaoTela`); peças em `src/components/movimento/` (`Pressable` com `tecla`, `CardVivo`, `ListaEscalonada`/`ListaItem`, `Revelar`, `TelaTransicao`, `JanelaBaixo`, `NumeroAnimado`). Tela nova/remodelada usa essas peças. "Pele Campo vivo" no fim do `index.css`: cards com `--shadow-vivo`, botão principal = tecla (`--tecla-base`), todo botão cede ao toque; peças `movimento/*` têm `data-mov` e ficam fora do `:active` do CSS. Só animar transform/opacity; respeitar menos movimento. **Logo "Semente de lotes"**: mestre `public/logo.svg`, `Logo.jsx` desenha inline (`animada`, `comNome`); ícones PNG por `npm run icones` — nunca editar os PNGs à mão. Próximas etapas (uma por vez): Início → Anotar → Lotes/Lote → Estoque → Dinheiro → demais.
```

---

### Task 12: Verificação completa

- [ ] **Step 1: Checagens**

Run, em ordem: `npm test` (esperado: todos passam, inclusive `movimento.test.js`); `npx eslint .` (esperado: nenhum `no-unused-vars` novo; total de problemas não maior que antes — 70); `npm run build` (OK); `npm run schema:check` (OK).

- [ ] **Step 2: Navegador (harness, 375×812)** — com o servidor de dev pelo `preview_start`:
1. Tocar num botão verde principal: afunda (tecla) e volta.
2. Cards da tela inicial com a sombra verde nova.
3. Trocar Início → Estoque (desliza da direita) e Estoque → Início (da esquerda); abrir um lote (da direita) e voltar (da esquerda); sem rolagem horizontal.
4. Botão Anotar central: afunda e volta; moldura branca preservada.
5. Recarregar: logo animada no carregamento.
6. Menos movimento: no Chrome não há como emular pelo app; conferir por leitura que toda peça usa `useReducedMotion` e que o bloco `@media (prefers-reduced-motion: reduce)` existe no CSS gerado (`grep -c "prefers-reduced-motion" dist/assets/*.css` ≥ 1).
7. `JanelaBaixo` no harness: abre acima da barra inferior; fecha tocando fora.
8. `read_console_messages` sem erros.

- [ ] **Step 3: Restaurar o harness** — `git checkout src/main.jsx` se a linha do harness foi ligada; `git status` não deve listar `src/__harness*`.

- [ ] **Step 4: Relatar ao usuário** com print e pedir autorização para commit/push/deploy (CLAUDE.md).
