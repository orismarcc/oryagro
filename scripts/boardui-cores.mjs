// Converte cores soltas (hsl/hex/classes Tailwind) do OryAgro para a paleta BoardUI.
// Uso: node cores.mjs <raiz-do-projeto> [--dry]
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const DRY = process.argv.includes('--dry');

// ── Paleta Tailwind v4 (oklch) → sRGB ────────────────────────────────────────
const themeCss = fs.readFileSync(path.join(ROOT, 'node_modules/tailwindcss/theme.css'), 'utf8');
const FAMS = ['neutral', 'emerald', 'red', 'orange', 'amber', 'yellow', 'teal', 'sky', 'blue', 'indigo', 'violet', 'purple', 'pink', 'rose'];
const pal = {};
for (const m of themeCss.matchAll(/--color-([a-z]+)-(\d+):\s*oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)/g)) {
  const [, fam, step, L, C, H] = m;
  if (!FAMS.includes(fam)) continue;
  (pal[fam] ||= {})[step] = oklchToRgb(+L / 100, +C, +H);
}
// Overrides do BoardUI
pal.neutral['100'] = hexToRgb('#f7f7f7');
pal.neutral['200'] = hexToRgb('#ebebeb');

function oklchToRgb(L, C, H) {
  const h = H * Math.PI / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
  return lin.map(v => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); });
}
function hexToRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
function rgbToHex(c) { return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); }
function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
}
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}
function toLab(rgb) {
  const lin = rgb.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]);
  const m = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]);
  const s = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
const dist = (a, b) => { const A = toLab(a), B = toLab(b); return Math.hypot(A[0] - B[0], (A[1] - B[1]) * 0.6, (A[2] - B[2]) * 0.6); };

function familia(rgb) {
  const [h, s, l] = rgbToHsl(rgb);
  if (l >= 99.5) return 'white';
  if (l <= 2) return 'black';
  if (s < 22) return 'neutral';
  if (h < 15 || h >= 340) return 'red';
  if (h < 38) return 'orange';
  if (h < 52) return 'amber';
  if (h < 70) return 'yellow';
  if (h < 172) return 'emerald';
  if (h < 192) return 'teal';
  if (h < 205) return 'sky';
  if (h < 235) return 'blue';
  if (h < 255) return 'indigo';
  if (h < 275) return 'violet';
  if (h < 300) return 'purple';
  return 'pink';
}
function maisProximo(rgb, fam) {
  if (fam === 'white' || fam === 'black') return { fam, step: null, rgb: fam === 'white' ? [255, 255, 255] : [0, 0, 0] };
  let best = null;
  for (const [step, c] of Object.entries(pal[fam])) {
    const d = dist(rgb, c);
    if (!best || d < best.d) best = { fam, step, rgb: c, d };
  }
  return best;
}
const nomeFam = f => (f === 'emerald' ? 'accent' : f);
function tokenVar(rgb) {
  const p = maisProximo(rgb, familia(rgb));
  return p.step ? `var(--color-${nomeFam(p.fam)}-${p.step})` : `var(--color-${p.fam})`;
}
function tokenHex(rgb) { return rgbToHex(maisProximo(rgb, familia(rgb)).rgb); }
const comAlfa = (v, a) => (a == null ? v : `color-mix(in srgb, ${v} ${Math.round(parseFloat(a) * 1000) / 10}%, transparent)`);

// ── Arquivos ─────────────────────────────────────────────────────────────────
const LITERAL = new Set(['App.jsx', 'ComparacaoCulturas.jsx', 'CroquiGenerator.jsx', 'CurvaProducaoChart.jsx', 'RentabilidadePorCultura.jsx', 'TabProducao.jsx', 'ResultadoPanel.jsx', 'TalhaoMapEditor.jsx', 'TalhaoMapPreview.jsx']);
// App.jsx entra na lista só pelo hex (usa ${c}18 com cores de cultura); o hsl dele vira var normalmente.
const HSL_VAR_MESMO_LITERAL = new Set(['App.jsx']);

function arquivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return arquivos(p);
    return /\.jsx$/.test(e.name) ? [p] : [];
  });
}

const RE_HSL = /hsl\((\d+(?:\.\d+)?) (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%(?: \/ ([\d.]+))?\)/g;
const RE_HEX = /#([0-9a-fA-F]{6})\b/g;
const PREF = '(text|bg|border|border-[trblxy]|ring|ring-offset|from|to|via|fill|stroke|divide|outline|shadow|placeholder|decoration|accent|caret)';
const RE_CLS = new RegExp(`(?<![\\w-])${PREF}-(gray|slate|zinc|stone|green|emerald|verde|ambar|terra|dourado|papel|borda)(?:-(\\d{2,3}|dark))?(\\/\\d+)?(?![\\w-])`, 'g');
const CUSTOM = {
  verde: { 900: '#163820', 800: '#1e4d2b', 700: '#2d6a4f', 500: '#40916c', 400: '#52b788', 100: '#d8f3dc', 50: '#f0faf3' },
  ambar: { 800: '#8a3414', 600: '#b5451b', 400: '#e07b56', 100: '#fde8e0', 50: '#fff5f2' },
  terra: { 800: '#4a2f0a', 600: '#7b4f12', 400: '#b5832a', 100: '#f5e6d3', 50: '#fdf8f2' },
  dourado: { 600: '#a07810', 400: '#d4a017', 100: '#fff8e1' },
};

const stats = { arquivos: 0, hsl: 0, hex: 0, cls: 0, concat: 0 };
for (const f of arquivos(path.join(ROOT, 'src'))) {
  const base = path.basename(f);
  const literal = LITERAL.has(base);
  const hslLiteral = literal && !HSL_VAR_MESMO_LITERAL.has(base);
  let s = fs.readFileSync(f, 'utf8');
  const orig = s;

  // 1) `${cor}1a` / cor + '40' → color-mix (só onde a cor pode virar var)
  if (!literal) {
    s = s.replace(/\$\{([^{}]+)\}([0-9a-fA-F]{2})(?=[`\s'";,)])/g, (_, expr, hh) => {
      stats.concat++;
      return `color-mix(in srgb, \${${expr}} ${Math.round(parseInt(hh, 16) / 2.55)}%, transparent)`;
    });
    s = s.replace(/([A-Za-z_][\w.?]*)\s*\+\s*'([0-9a-fA-F]{2})'/g, (_, expr, hh) => {
      stats.concat++;
      return `\`color-mix(in srgb, \${${expr}} ${Math.round(parseInt(hh, 16) / 2.55)}%, transparent)\``;
    });
  }
  // 2) hsl(...)
  s = s.replace(RE_HSL, (_, h, sa, l, a) => {
    stats.hsl++;
    const rgb = hslToRgb(+h, +sa, +l);
    if (hslLiteral) {
      const hex = tokenHex(rgb);
      return a == null ? hex : hex + Math.round(parseFloat(a) * 255).toString(16).padStart(2, '0');
    }
    return comAlfa(tokenVar(rgb), a);
  });
  // 3) #rrggbb
  s = s.replace(RE_HEX, (_, hx) => {
    stats.hex++;
    const rgb = hexToRgb(hx);
    return literal ? tokenHex(rgb) : tokenVar(rgb);
  });
  // 4) classes Tailwind
  s = s.replace(RE_CLS, (m, pre, fam, step, op = '') => {
    stats.cls++;
    if (['gray', 'slate', 'zinc', 'stone'].includes(fam)) return `${pre}-neutral-${step ?? '500'}${op}`;
    if (fam === 'green' || fam === 'emerald') return `${pre}-accent-${step ?? '500'}${op}`;
    if (fam === 'papel') return `${pre}-neutral-${step === 'dark' ? '200' : '100'}${op}`;
    if (fam === 'borda') return `${pre}-neutral-200${op}`;
    const rgb = hexToRgb(CUSTOM[fam][step]);
    const alvo = { verde: 'emerald', ambar: 'orange', terra: 'amber', dourado: 'amber' }[fam];
    const p = maisProximo(rgb, alvo);
    return `${pre}-${nomeFam(p.fam)}-${p.step}${op}`;
  });

  if (s !== orig) {
    stats.arquivos++;
    if (!DRY) fs.writeFileSync(f, s);
  }
}
console.log(stats);
