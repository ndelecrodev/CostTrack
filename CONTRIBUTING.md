# Guia de contribuição

Este guia descreve o fluxo de branches, o padrão de commits, as regras de Pull Request e como sai um release.

## Princípios

- Nunca versione segredos. `.env` fica fora do Git; apenas `.env.example` é versionado.
- A pasta `handoff/` não é versionada.
- Nunca adicione atribuição, menção ou coautoria de IA em commits, PRs ou arquivos. O gancho `commit-msg` recusa essas mensagens; não contorne com `--no-verify`.
- Depois de clonar, rode `git config core.hooksPath .githooks`.

## Branches

Há uma branch de longa duração: a `main`, sempre estável. Ninguém faz commit nem push direto nela.

- Cada assunto novo (feature, correção, chore, documentação) vive numa branch própria criada a partir da `main` atualizada.
- A branch volta para a `main` por Pull Request, com merge por **squash**.
- Deixe as branches viverem poucos dias e mantenha cada uma focada em um único assunto.

Formato: `<tipo>/<nome-curto>`, em minúsculas, com hífens e sem acento. Com issue: `<tipo>/<numero>-<nome-curto>`.

Tipos: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `style`, `ci`, `perf`, `build`, `revert`.

```
feat/expenses-list
fix/theme-flash-on-load
chore/update-dependencies
ci/pipelines-and-release-flow
feat/123-bulk-mark-as-paid
```

O prefixo da branch define o label da PR (ver `.github/labeler.yml`), e o label define a seção das notas de release.

## Commits

Seguimos o [Conventional Commits 1.0](https://www.conventionalcommits.org/pt-br/v1.0.0/), em inglês, no imperativo, em minúsculas, sem ponto final e com título de até 72 caracteres.

```
<tipo>(<escopo opcional>): <descrição no imperativo>

<corpo opcional: o porquê da mudança>

<rodapé opcional: Closes #12 | Refs #12 | BREAKING CHANGE: ...>
```

| Tipo | Quando usar |
|---|---|
| `feat` | Nova funcionalidade |
| `fix` | Correção de bug |
| `docs` | Somente documentação |
| `style` | Formatação, sem mudar comportamento |
| `refactor` | Reestruturação sem mudar comportamento |
| `perf` | Melhoria de desempenho |
| `test` | Testes |
| `build` | Build e dependências |
| `ci` | Pipelines e workflows |
| `chore` | Manutenção e configuração |
| `revert` | Reversão de commit anterior |

Escopos usuais: `auth`, `workspaces`, `dashboard`, `expenses`, `projects`, `reports`, `team`, `settings`, `profile`, `ui`, `theme`, `export`, `db`, `deps`, `ci`, `repo`, `a11y`.

```
feat(expenses): add bulk mark as paid
fix(theme): apply saved theme before first paint
test(export): cover csv formula injection
chore(deps): update react-query
ci(repo): add secret scanning
```

Regras:

- Commits pequenos e atômicos: uma mudança lógica por commit.
- Mudança incompatível usa `!` no tipo e `BREAKING CHANGE:` no rodapé.
- Evite mensagens vagas ("update", "wip", "fixes").

## Pull Requests

- Base: `main`. O título segue o padrão de commits, pois o squash o usa como mensagem final e como linha das notas de release. O workflow `pr-title` valida o título.
- Preencha o template em `.github/pull_request_template.md`.
- Use rascunho (draft) enquanto estiver incompleta.
- Antes de abrir: `npm run typecheck && npm run lint && npm test`.
- O workflow `ci` (tipos, lint, testes e build) e o `security` (CodeQL, gitleaks, `npm audit` e revisão de dependências) precisam passar.

## Releases

Cada merge na `main` atualiza um **rascunho de release** (workflow `release-drafter`), com as PRs agrupadas por label e a próxima versão SemVer calculada:

- label `major` ou `breaking`: sobe a versão maior;
- `feature`: sobe a menor;
- demais (`fix`, `performance`, `refactor`, `documentation`, `test`, `chore`, `dependencies`): sobe o patch.

Publicar o rascunho na página de Releases cria a tag `vX.Y.Z` e é a aprovação do release.

## Convenções de código

- Identificadores e commits em inglês; textos de interface em português do Brasil.
- Siga o ESLint e o Prettier do repositório.
- Nenhum `dangerouslySetInnerHTML` e nenhum `console.log` com dados.
