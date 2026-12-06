---
name: oryagro-pronto
description: Definição de pronto do OryAgro — checklist obrigatório antes de dizer que terminou, commitar, publicar (Vercel) ou verificar produção. Inclui remover o harness, formato do commit, deploy e atualização do CLAUDE.md e das skills.
---

# OryAgro — quando está pronto

Só diga "pronto" com evidência. Se algo não pôde ser testado (tela que exige login, celular real), diga exatamente o quê.

## 1. Código
- [ ] Regra de negócio em lib pura com teste (`src/lib/*.js` + `*.test.js`); componente só orquestra.
- [ ] Mesma regra em todos os caminhos (skill **oryagro-impacto**).
- [ ] Textos de UI em português simples; tela no padrão (skill **oryagro-tela**); conteúdo agronômico pela skill **oryagro-agronomia**.

## 2. Verificação (rodar, não supor)
```
npm test
npx eslint .        # zero no-unused-vars; hoje há 70 problemas antigos (React Compiler em legado) — não pode subir
npm run build
npm run schema:check   # sempre que tocar no banco ou em colunas usadas pelo código
```
- [ ] Visível no navegador? Testar no harness (`?harness`, preview `oryagro-dev`, porta 5199) em tamanho mobile; voltar o viewport para desktop no fim.

## 3. Harness fora do commit
- [ ] `git checkout -- src/main.jsx` (remove a linha `if (new URLSearchParams(location.search).has('harness')) …`).
- [ ] `src/__harness.jsx` e `src/__harness_fixtures.json` **nunca** entram no `git add` (adicione arquivos por nome, não `git add -A`).
- [ ] Se mexeu nas fixtures para teste, restaurar o backup delas.
- O hook `pre-commit` bloqueia se esquecer (scripts/hooks/pre-commit-oryagro.sh).

## 4. Documentação viva
- [ ] **CLAUDE.md** atualizado com a decisão/regra nova (seção certa; datas absolutas).
- [ ] **Skills afetadas atualizadas no mesmo commit**: mudou padrão visual → `oryagro-tela`; dependência nova → `oryagro-impacto`; gatilho/migration → `oryagro-dados`; regra agronômica → `oryagro-agronomia`; checklist/deploy → esta.

## 5. Commit (só quando o usuário pedir ou já tiver autorizado na conversa)
- Mensagem em português, estilo `tipo(área): o que mudou para o produtor` — ex.: `fix(estoque): compra com divisão entre sócios agora dá entrada no estoque`. Tipos: feat, fix, refactor, docs, chore.
- Terminar com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Migration nova no commit → o pre-commit roda `scripts/validate-migrations.js` e avisa se não estiver registrada.

## 6. Publicar (só com autorização)
1. `git push`
2. `npx vercel --prod --yes` (sem integração Git — só publica assim)
3. Conferir produção: baixar `https://oryagro.vercel.app`, pegar os chunks do bundle novo e `grep` pelas strings novas; console sem erros.
4. Banco: migration aplicada e versionada (skill **oryagro-dados**).
5. Host externo novo → CSP do `vercel.json`.

## 7. Relato final
O que mudou (para o produtor), o que foi verificado e como, o que **não** foi testado, commits/deploy feitos, pendências e ofertas.

## Manutenção
Mudou o processo (comando, contagem do lint, forma de deploy, harness) → **atualize esta skill e o CLAUDE.md no mesmo commit**.
