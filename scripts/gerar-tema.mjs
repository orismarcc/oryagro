/**
 * Gera src/styles/tema-mata.css — tema "Mata fechada" (verde escuro, letra clara).
 *   npm run tema
 *
 * O app usa as escalas de cor de um jeito só: 50–200 em fundos/bordas, 600–900 em
 * textos. Por isso o tema ESPELHA cada escala (50 vira fundo escuro tingido, 700
 * vira texto claro) e as telas seguem sem mudança. Exceções tratadas aqui:
 *  - cor cheia atrás de letra branca (botão, chip) volta ao tom original;
 *  - branco fixo vira o tom do cartão;
 *  - cor da cultura usada como TEXTO é clareada (como fundo fica igual).
 * Vale só na tela: impressão e PDF continuam claros.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CULTURAS } from '../src/data/culturas.js';

const CORES = {
  topo: '#1b2b23', fundo: '#22352b', poco: '#283d32', cartao: '#30483b', selecionado: '#4c6d5b',
  neutral: {
    50: '#22352b', 100: '#3a5446', 200: '#456152', 300: '#5c7a69', 400: '#a3b8ab', 500: '#bccdc2',
    600: '#cad9cf', 700: '#d8e4db', 800: '#e4ede6', 900: '#eef5ef', 925: '#f2f8f3', 950: '#f4f9f5',
  },
};
const HUES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue',
  'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
const tw = readFileSync('node_modules/tailwindcss/theme.css', 'utf8');
const original = (h, n) => tw.match(new RegExp(`--color-${h}-${n}:\\s*([^;]+);`))[1].trim();
const matiz = (h) => Number(original(h, 600).match(/oklch\(\S+ \S+ ([\d.]+)/)[1]);

const linhas = [];
const p = (s) => linhas.push(s);
for (const fam of ['neutral', 'gray', 'slate', 'zinc', 'stone']) {
  for (const [n, v] of Object.entries(CORES.neutral)) if (fam === 'neutral' || n !== '925') p(`--color-${fam}-${n}: ${v};`);
}
for (const h of HUES) {
  const a = matiz(h);
  const escala = {
    50: `oklch(0.415 0.052 ${a})`, 100: `oklch(0.45 0.066 ${a})`, 200: `oklch(0.53 0.085 ${a})`, 300: `oklch(0.62 0.11 ${a})`,
    400: original(h, 500), 500: `oklch(0.8 0.125 ${a})`, 600: `oklch(0.84 0.1 ${a})`, 700: `oklch(0.87 0.085 ${a})`,
    800: `oklch(0.9 0.065 ${a})`, 900: original(h, 100), 950: original(h, 50),
  };
  for (const [n, v] of Object.entries(escala)) p(`--color-${h}-${n}: ${v};`);
}
for (const n of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) p(`--color-accent-${n}: var(--color-emerald-${n});`);

const VERDE = { 400: '#10a873', 500: '#0b8f62', 600: '#067a53', 700: '#047857', 800: '#065f46', 900: '#064e3b' };
const cheio = (h, n) => (h === 'accent' || h === 'emerald' ? VERDE[n] : original(h, n));
const solidos = [];
for (const h of ['accent', 'red', 'orange', 'amber', 'blue', 'purple', 'green', 'teal', 'indigo']) {
  for (const n of [500, 600, 700, 800]) {
    // só a própria variável, só neste elemento: borda e brilho acompanham
    solidos.push(`  [style*="background: var(--color-${h}-${n})"], [style*="background-color: var(--color-${h}-${n})"], .bg-${h}-${n} { --color-${h}-${n}: ${cheio(h, n)}; }`);
  }
}

const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => c.map(v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })
  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function clarear(hex) { // mistura com branco até ler bem até sobre o cartão mais claro
  let c = rgb(hex);
  for (let t = 0; t <= 1 && contraste(c, rgb(CORES.selecionado)) < 4.5; t += 0.02) c = rgb(hex).map(v => Math.round(v + (255 - v) * t));
  return `rgb(${c.join(', ')})`;
}
const extras = ['#009966', '#888888', '#aaaaaa'];
const textoCultura = [...new Set([...Object.values(CULTURAS).map(c => c.cor), ...extras])].filter(Boolean).map(hex => {
  const r = `rgb(${rgb(hex).join(', ')})`;
  return `  [style^="color: ${r}"], [style*="; color: ${r}"], svg[stroke="${hex}"] { color: ${clarear(hex)} !important; stroke: ${clarear(hex)}; }`
    .replace(`; stroke: ${clarear(hex)}; }`, '; }') + `\n  svg[stroke="${hex}"] { stroke: ${clarear(hex)}; }`;
});

// letra escura sobre cor de cultura clara demais para letra branca (ex.: amarelo do maracujá)
const fundoClaro = [...new Set(Object.values(CULTURAS).map(c => c.cor))].filter(h => h && contraste([255, 255, 255], rgb(h)) < 3.2)
  .map(h => `  [style*="background: rgb(${rgb(h).join(', ')})"] { color: ${CORES.topo} !important; }`);

const css = `/* GERADO por scripts/gerar-tema.mjs — não editar à mão (npm run tema). */
@media screen {
  html:root { /* ganha do :root das peles, que vem depois no index.css */
    color-scheme: dark;
${linhas.map(l => '    ' + l).join('\n')}

    --color-background-full: ${CORES.topo};
    --color-background: ${CORES.fundo};
    --color-background-primary-default: ${CORES.cartao};
    --color-background-inner-default: ${CORES.cartao};
    --color-background-secondary-default: ${CORES.poco};
    --color-border-button-white: ${CORES.cartao};
    --color-border-checkbox-default: ${CORES.neutral[400]};
    --color-border-checkbox-white: ${CORES.cartao};
    --fundo-campo: ${CORES.poco};

    --gradient-button-primary-default: linear-gradient(180deg, ${VERDE[500]} 0%, ${VERDE[600]} 100%);
    --gradient-button-primary-hover: linear-gradient(180deg, ${VERDE[400]} 0%, ${VERDE[500]} 100%);
    --gradient-button-primary-active: linear-gradient(180deg, ${VERDE[600]} 0%, ${VERDE[700]} 100%);
    --gradient-button-danger-default: linear-gradient(180deg, ${original('red', 500)} 0%, ${original('red', 600)} 100%);
    --gradient-button-danger-hover: linear-gradient(180deg, ${original('red', 400)} 0%, ${original('red', 500)} 100%);
    --gradient-button-danger-active: linear-gradient(180deg, ${original('red', 600)} 0%, ${original('red', 700)} 100%);

    --shadow-card: 0 1px 2px rgb(0 0 0 / 0.18);
    --shadow-vivo: 0 1px 2px rgb(0 0 0 / 0.18), 0 8px 20px -8px rgb(0 0 0 / 0.38);
    --shadow-vivo-alto: 0 2px 4px rgb(0 0 0 / 0.2), 0 14px 28px -10px rgb(0 0 0 / 0.48);
    --tecla-base: 0 4px 0 #04382a, inset 0 1px 0 rgb(255 255 255 / 0.2);
    --tecla-base-apertada: 0 1px 0 #04382a, inset 0 1px 0 rgb(255 255 255 / 0.2);
  }

  /* cor cheia atrás de letra branca */
${solidos.join('\n')}
  .gradient-primary, [class*="from-accent-"], [class*="to-accent-"], .bg-accent-400 {
    --color-accent-400: ${VERDE[400]}; --color-accent-500: ${VERDE[500]}; --color-accent-600: ${VERDE[600]}; --color-accent-700: ${VERDE[700]};
  }

  /* branco fixo vira cartão; a opção escolhida de um seletor (tem sombra) fica mais clara */
  .bg-white:not(.rounded-full),
  [style*="background: white"], [style*="background: rgb(255, 255, 255)"] { background-color: ${CORES.cartao} !important; }
  button[style*="background: white"][style*="box-shadow"],
  button[style*="background: rgb(255, 255, 255)"][style*="box-shadow"] { background-color: ${CORES.selecionado} !important; }

  /* cor da cultura como texto */
${textoCultura.join('\n')}
${fundoClaro.join('\n')}
  button[style*="background: var(--color-orange-500)"] { --color-orange-500: ${original('orange', 700)}; }
}
`;
writeFileSync('src/styles/tema-mata.css', css);
console.log('tema-mata.css', css.length, 'bytes');
