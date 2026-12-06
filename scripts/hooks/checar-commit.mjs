#!/usr/bin/env node
/**
 * Checagens do OryAgro antes de cada commit (chamado pelo .git/hooks/pre-commit).
 *
 * 1. BLOQUEIA se o harness de teste for entrar no commit:
 *    - a linha `?harness` dentro de src/main.jsx (versão staged), ou
 *    - qualquer arquivo src/__harness* staged.
 * 2. AVISA (não bloqueia) se um arquivo novo/alterado em supabase/migrations/
 *    não estiver registrado em supabase_migrations.schema_migrations
 *    (version = AAAAMMDD + 2 dígitos da sequência no dia, ordem alfabética).
 *
 * Saída 1 = bloqueado; 0 = pode seguir.
 * Uso manual: node scripts/hooks/checar-commit.mjs
 */
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (cmd) => execSync(`git ${cmd}`, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

const staged = git('diff --cached --name-only --diff-filter=ACMR').split('\n').map((s) => s.trim()).filter(Boolean);
let bloquear = false;

// ── 1. Harness ────────────────────────────────────────────────────────────────
const harnessArquivos = staged.filter((f) => /^src\/__harness/.test(f));
if (harnessArquivos.length) {
  console.error(`\n❌ Harness de teste no commit: ${harnessArquivos.join(', ')}`);
  console.error('   Tire do commit:  git restore --staged ' + harnessArquivos.join(' '));
  bloquear = true;
}
if (staged.includes('src/main.jsx')) {
  const main = git('show :src/main.jsx');
  if (/harness/.test(main)) {
    console.error('\n❌ src/main.jsx staged ainda tem a linha do harness (?harness).');
    console.error('   Remova:  git checkout -- src/main.jsx  (ou apague a linha) e faça git add de novo.');
    bloquear = true;
  }
}

// ── 2. Migrations registradas? ────────────────────────────────────────────────
const migs = staged.filter((f) => /^supabase\/migrations\/\d{8}_.+\.sql$/.test(f));
if (migs.length) {
  const pasta = join(ROOT, 'supabase', 'migrations');
  const todos = readdirSync(pasta).filter((f) => /^\d{8}_.+\.sql$/.test(f)).sort();
  const esperado = migs.map((caminho) => {
    const arq = caminho.split('/').pop();
    const dia = arq.slice(0, 8);
    const seq = todos.filter((f) => f.startsWith(dia)).indexOf(arq);
    return { arq, version: dia + String(seq).padStart(2, '0'), name: arq.slice(9, -4) };
  });

  let registrados = null;
  try {
    const env = Object.fromEntries(
      readFileSync(join(ROOT, '.env.local'), 'utf8').split('\n')
        .map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]),
    );
    const refPath = join(ROOT, 'supabase/.temp/project-ref');
    if (env.SUPABASE_ACCESS_TOKEN && existsSync(refPath)) {
      const ref = readFileSync(refPath, 'utf8').trim();
      const lista = esperado.map((e) => `'${e.version}'`).join(',');
      const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `select version, name from supabase_migrations.schema_migrations where version in (${lista})` }),
        signal: AbortSignal.timeout(8000),
      });
      const json = await res.json();
      if (Array.isArray(json)) registrados = new Map(json.map((r) => [r.version, r.name]));
    }
  } catch { /* sem rede/token: cai no aviso genérico */ }

  for (const e of esperado) {
    if (!registrados) {
      console.warn(`\n⚠️  Migration ${e.arq}: não consegui consultar o banco. Confira se está aplicada e registrada`);
      console.warn(`    em supabase_migrations.schema_migrations (version ${e.version}, name ${e.name}).`);
    } else if (!registrados.has(e.version)) {
      console.warn(`\n⚠️  Migration ${e.arq} NÃO está registrada no banco (version ${e.version}).`);
      console.warn('    Aplique, verifique com consulta e registre (skill oryagro-dados).');
    } else if (registrados.get(e.version) !== e.name) {
      console.warn(`\n⚠️  Version ${e.version} está registrada com outro nome ("${registrados.get(e.version)}" ≠ "${e.name}").`);
      console.warn('    A sequência do dia mudou? Histórico local precisa ser igual ao remoto.');
    }
  }
}

if (bloquear) {
  console.error('\nCommit bloqueado (scripts/hooks/checar-commit.mjs).\n');
  process.exit(1);
}
