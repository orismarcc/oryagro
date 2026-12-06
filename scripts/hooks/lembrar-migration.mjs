#!/usr/bin/env node
/**
 * Hook PostToolUse do Claude Code (Edit/Write): quando um arquivo de
 * supabase/migrations/ é criado ou alterado, devolve um lembrete para o
 * Claude aplicar, verificar e registrar a migration. Também lembra de manter
 * as skills/CLAUDE.md em dia quando elas mesmas são a regra alterada.
 */
let entrada = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { entrada += c; });
process.stdin.on('end', () => {
  let caminho = '';
  try { caminho = JSON.parse(entrada)?.tool_input?.file_path || ''; } catch { return; }
  const p = caminho.replace(/\\/g, '/');
  let aviso = '';
  if (/supabase\/migrations\/[^/]+\.sql$/.test(p)) {
    aviso = `Migration alterada (${p.split('/').pop()}). Antes de commitar: aplicar no banco, verificar com consulta, `
      + 'registrar em supabase_migrations.schema_migrations (version AAAAMMDD+seq do dia, name = resto do nome), '
      + 'atualizar scripts/schema-doctor.mjs se o código depender dela e rodar npm run schema:check (skill oryagro-dados).';
  } else if (/src\/(styles\/theme\.css|index\.css)$/.test(p) || /src\/components\/base\//.test(p)) {
    aviso = 'Estilo/base visual alterado: se o PADRÃO mudou, atualize a skill oryagro-tela e o CLAUDE.md §8 no mesmo commit.';
  }
  if (aviso) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: aviso } }));
  }
});
