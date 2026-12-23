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
const mascaravel = composto(0.72, '#ffffff'); // zona segura do Android (círculo de 80%)
const apple = composto(0.78, '#ffffff');     // iPhone não aceita transparência

png(normal, 192, 'public/icons/icon-192.png');
png(normal, 512, 'public/icons/icon-512.png');
png(mascaravel, 192, 'public/icons/icon-192-maskable.png');
png(mascaravel, 512, 'public/icons/icon-512-maskable.png');
png(apple, 180, 'public/icons/apple-touch-icon.png');
png(composto(1, null), 32, 'public/icons/favicon-32.png');
png(composto(1, null), 16, 'public/icons/favicon-16.png');
png(normal, 1024, 'public/pwa-icon-source.png');
