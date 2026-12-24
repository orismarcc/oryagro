/**
 * Gera src/styles/tema.css — tema "Sálvia" (fundo verde-acinzentado, cartões creme,
 * letra verde bem escura; nenhum branco puro).
 *   npm run tema
 *
 * O app usa as escalas de cor de um jeito só: 50–200 em fundos/bordas, 500–900 em
 * textos. O tema tinge os fundos (sem branco) e escurece os tons de texto para lerem
 * bem até sobre a sálvia. Exceções tratadas aqui:
 *  - cor cheia de fundo (botão, chip, barra) volta ao tom original, mais vivo;
 *  - branco fixo vira o tom do cartão;
 *  - cor da cultura usada como TEXTO é escurecida (como fundo fica igual).
 * Vale só na tela: impressão e PDF continuam iguais.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CULTURAS } from '../src/data/culturas.js';

const CORES = {
  topo: '#d3ded5', fundo: '#d3ded5', poco: '#e0e8e0', cartao: '#eef3ec', campo: '#f7f9f4', selecionado: '#fafcf8', letra: '#16241c',
  neutral: {
    50: '#d3ded5', 100: '#dbe4db', 200: '#c3d0c6', 300: '#a9baad', 400: '#56695d', 500: '#47584d',
    600: '#3b4b41', 700: '#2f3e35', 800: '#223029', 900: '#1a2820', 925: '#18261e', 950: '#16241c',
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
    50: `oklch(0.92 0.04 ${a})`, 100: `oklch(0.885 0.058 ${a})`, 200: `oklch(0.82 0.08 ${a})`, 300: `oklch(0.73 0.11 ${a})`,
    400: `oklch(0.53 0.13 ${a})`, 500: `oklch(0.5 0.13 ${a})`, 600: `oklch(0.475 0.125 ${a})`, 700: `oklch(0.44 0.115 ${a})`,
    800: `oklch(0.39 0.095 ${a})`, 900: `oklch(0.33 0.07 ${a})`, 950: `oklch(0.28 0.05 ${a})`,
  };
  for (const [n, v] of Object.entries(escala)) p(`--color-${h}-${n}: ${v};`);
}
for (const n of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) p(`--color-accent-${n}: var(--color-emerald-${n});`);
p('--color-emerald-600: #04603f;'); // o verde da marca nos textos
p('--color-emerald-700: #04603f;');

const VERDE = { 400: '#10a873', 500: '#0b8f62', 600: '#067a53', 700: '#047857', 800: '#065f46', 900: '#064e3b' };
const cheio = (h, n) => (h === 'accent' || h === 'emerald' ? VERDE[n] : original(h, n));
const solidos = [];
for (const h of ['accent', 'red', 'orange', 'amber', 'blue', 'purple', 'green', 'teal', 'indigo',
  'emerald', 'sky', 'lime', 'pink', 'yellow', 'rose']) {
  for (const n of [500, 600, 700, 800]) {
    // só a própria variável, só neste elemento: borda e brilho acompanham
    solidos.push(`  [style*="background: var(--color-${h}-${n})"], [style*="background-color: var(--color-${h}-${n})"], .bg-${h}-${n} { --color-${h}-${n}: ${cheio(h, n)}; }`);
  }
}

const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => c.map(v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })
  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function escurecer(hex) { // mistura com preto até ler bem até sobre o fundo sálvia
  let c = rgb(hex);
  for (let t = 0; t <= 1 && contraste(c, rgb(CORES.fundo)) < 4.5; t += 0.02) c = rgb(hex).map(v => Math.round(v * (1 - t)));
  return `rgb(${c.join(', ')})`;
}
const extras = ['#009966', '#888888', '#aaaaaa'];
const textoCultura = [...new Set([...Object.values(CULTURAS).map(c => c.cor), ...extras])].filter(Boolean).map(hex => {
  const r = `rgb(${rgb(hex).join(', ')})`;
  return `  [style^="color: ${r}"], [style*="; color: ${r}"], svg[stroke="${hex}"] { color: ${escurecer(hex)} !important; stroke: ${escurecer(hex)}; }`
    .replace(`; stroke: ${escurecer(hex)}; }`, '; }') + `\n  svg[stroke="${hex}"] { stroke: ${escurecer(hex)}; }`;
});

// letra escura sobre cor de cultura clara demais para letra branca (ex.: amarelo do maracujá)
const fundoClaro = [...new Set(Object.values(CULTURAS).map(c => c.cor))].filter(h => h && contraste([255, 255, 255], rgb(h)) < 3.2)
  .map(h => `  [style*="background: rgb(${rgb(h).join(', ')})"] { color: ${CORES.letra} !important; }`);

const css = `/* GERADO por scripts/gerar-tema.mjs — não editar à mão (npm run tema). */
@media screen {
  html:root { /* ganha do :root das peles, que vem depois no index.css */
    color-scheme: light;
${linhas.map(l => '    ' + l).join('\n')}

    --color-background-full: ${CORES.topo};
    --color-background: ${CORES.fundo};
    --color-background-primary-default: ${CORES.cartao};
    --color-background-inner-default: ${CORES.cartao};
    --color-background-secondary-default: ${CORES.poco};
    --color-border-button-white: ${CORES.cartao};
    --color-border-checkbox-default: ${CORES.neutral[400]};
    --color-border-checkbox-white: ${CORES.cartao};
    --fundo-campo: ${CORES.campo};

    --gradient-button-primary-default: linear-gradient(180deg, ${VERDE[500]} 0%, ${VERDE[600]} 100%);
    --gradient-button-primary-hover: linear-gradient(180deg, ${VERDE[400]} 0%, ${VERDE[500]} 100%);
    --gradient-button-primary-active: linear-gradient(180deg, ${VERDE[600]} 0%, ${VERDE[700]} 100%);
    --gradient-button-danger-default: linear-gradient(180deg, ${original('red', 500)} 0%, ${original('red', 600)} 100%);
    --gradient-button-danger-hover: linear-gradient(180deg, ${original('red', 400)} 0%, ${original('red', 500)} 100%);
    --gradient-button-danger-active: linear-gradient(180deg, ${original('red', 600)} 0%, ${original('red', 700)} 100%);

    --shadow-card: 0 1px 2px rgb(22 36 28 / 0.08);
    --shadow-vivo: 0 1px 2px rgb(22 36 28 / 0.08), 0 8px 20px -10px rgb(22 36 28 / 0.22);
    --shadow-vivo-alto: 0 2px 4px rgb(22 36 28 / 0.1), 0 14px 28px -12px rgb(22 36 28 / 0.3);
    --tecla-base: 0 4px 0 #034a35, inset 0 1px 0 rgb(255 255 255 / 0.2);
    --tecla-base-apertada: 0 1px 0 #034a35, inset 0 1px 0 rgb(255 255 255 / 0.2);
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
writeFileSync('src/styles/tema.css', css);
console.log('tema.css', css.length, 'bytes');
