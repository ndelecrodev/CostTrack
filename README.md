<a id="top"></a>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/costtrack-logo-white.svg">
  <img src="public/costtrack-logo.svg" alt="Logo do CostTrack" width="320">
</picture>

**Plataforma interna de administração de recursos financeiros: orçamento × realizado por projeto, espaços de trabalho isolados, aprovações, relatórios e exportação para Excel e CSV.**

[![Status](https://img.shields.io/badge/status-em_desenvolvimento-F59E0B?style=for-the-badge&labelColor=16296B)](#roadmap)

[Sobre](#sobre) ·
[Funcionalidades](#funcionalidades) ·
[Como rodar](#como-rodar) ·
[Estrutura](#estrutura-do-projeto) ·
[Segurança](#segurança) ·
[Contribuindo](#contribuindo) ·
[Licença e uso](#licença-e-uso)

</div>

---

## Sumário

- [Licença e uso](#licença-e-uso)
- [Sobre](#sobre)
- [Funcionalidades](#funcionalidades)
- [Espaços de trabalho e perfis](#espaços-de-trabalho-e-perfis)
- [Tecnologias](#tecnologias)
- [Como rodar](#como-rodar)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Scripts](#scripts)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Testes](#testes)
- [Deploy](#deploy)
- [Segurança](#segurança)
- [Roadmap](#roadmap)
- [Contribuindo](#contribuindo)

## Licença e uso

> [!IMPORTANT]
> **Este código é proprietário e de uso interno. Todos os direitos reservados.** É proibido copiar, reutilizar, redistribuir, modificar ou hospedar este código, no todo ou em parte, sem autorização prévia e por escrito do titular. Nenhuma licença é concedida. Veja o arquivo [`LICENSE`](LICENSE).

<p align="right"><a href="#top">voltar ao topo</a></p>

## Sobre

O **CostTrack** reúne, em um só lugar confiável, o controle de custos de cada empresa ou negócio: quanto foi orçado, quanto foi pago, quanto ainda vai ser pago e quanto sobra. O primeiro módulo é **Custos**. A base (espaços, perfis e Portfólio) já comporta novos módulos, como receitas, contas e caixa, sem refazer a estrutura.

Cada empresa é um **espaço de trabalho** com equipe, projetos, lançamentos e regras de aprovação próprios. Os dados de um espaço nunca aparecem em outro, e o isolamento é garantido pelo banco de dados, não só pela interface.

<p align="right"><a href="#top">voltar ao topo</a></p>

## Funcionalidades

| Área | O que entrega |
|---|---|
| **Acesso** | Login, recuperação de senha, sessão com expiração por inatividade e contas criadas apenas pelo proprietário |
| **Espaços** | Vários espaços isolados, seletor de espaço, arquivamento e reativação |
| **Portfólio** | Visão consolidada dos espaços de que a pessoa participa, com alertas e gráfico por espaço |
| **Visão geral** | Indicadores (orçamento, realizado, a pagar, saldo), gráfico mês a mês e lista "Precisa de atenção", com a definição de cada número |
| **Lançamentos** | Filtros, busca, ordenação, seleção em lote, moeda BRL/USD, repetição, comprovante, exclusão com "Desfazer" e atalhos de teclado |
| **Aprovações** | Fila para pedidos acima do limite, aprovação, recusa com motivo, reenvio e histórico |
| **Projetos** | Orçamento por categoria, barra de uso com alerta e detalhe orçado × realizado |
| **Relatórios** | Modelos com filtros e exportação em Excel (5 abas, fórmulas e impressão A4) e CSV |
| **Administração** | Equipe, categorias, fornecedores, preferências, registro de atividade e perfil |
| **Aparência** | Tema claro, escuro ou do sistema, layout responsivo para desktop e celular |

<p align="right"><a href="#top">voltar ao topo</a></p>

## Espaços de trabalho e perfis

O perfil vale **dentro de cada espaço**: a mesma pessoa pode ser administradora num espaço, gestora noutro e leitora num terceiro.

| Ação | Administrador | Gestor | Leitor |
|---|:-:|:-:|:-:|
| Ver painel, lançamentos, projetos e relatórios | sim | sim | sim |
| Criar lançamento | sim | sim | não |
| Aprovar ou recusar pedido | sim | não | não |
| Criar e editar projeto | sim | sim | não |
| Equipe, configurações e atividade | sim | não | não |

As regras completas ficam no banco (RLS e funções). A interface apenas esconde o que a pessoa não pode usar.

<p align="right"><a href="#top">voltar ao topo</a></p>

## Tecnologias

| Camada | Tecnologias |
|---|---|
| **Front-end** | Vite, React 18, TypeScript estrito, react-router (HashRouter), TanStack Query, zod |
| **Estilo** | CSS Modules com variáveis (tokens claro e escuro), Inter auto-hospedada, lucide-react |
| **Back-end** | Supabase (PostgreSQL com RLS, funções RPC, Auth e Storage) |
| **Exportação** | exceljs (carregado sob demanda) e CSV próprio |
| **Testes** | Vitest, Testing Library, Playwright e axe-core |
| **Ferramentas** | ESLint, Prettier, GitHub Actions e GitHub Pages |

<p align="right"><a href="#top">voltar ao topo</a></p>

## Como rodar

Pré-requisitos: Node.js LTS e um projeto Supabase com o banco já configurado. Os scripts SQL são mantidos fora deste repositório, por segurança.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Preencha o `.env` com a URL e a chave anônima do seu projeto (veja abaixo). O app abre em `http://localhost:5173`.

## Variáveis de ambiente

Copie `.env.example` para `.env`. O arquivo `.env` nunca é versionado.

| Variável | Descrição |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Chave anônima (pública) do projeto |
| `VITE_BASE_PATH` | Caminho base do site, por exemplo `/CostTrack/` no GitHub Pages |

A chave `service_role` nunca entra neste projeto.

<p align="right"><a href="#top">voltar ao topo</a></p>

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run typecheck` | Verificação de tipos |
| `npm run lint` | ESLint |
| `npm test` | Testes unitários e de componentes |
| `npm run test:e2e` | Fluxos, acessibilidade, teclado e CSP com Playwright (backend simulado) |
| `npm run test:lighthouse` | Lighthouse (precisa do app em `npm run preview`) |

## Estrutura do projeto

```
CostTrack/
├── src/
│   ├── app/          Roteamento, layout, providers e ErrorBoundary
│   ├── features/     auth, workspaces, dashboard, expenses, projects, reports, team, settings, profile
│   ├── lib/          Cliente Supabase, dinheiro, datas, tema e exportação
│   ├── components/   Componentes de interface
│   └── styles/       Tokens e estilos base
├── public/           Marca, favicons e ícones
└── .github/          Workflow de deploy
```

Cada feature tem `api.ts` (chamadas ao Supabase), `hooks.ts` (React Query) e seus componentes. Nenhum componente fala direto com o Supabase.

## Testes

Funções puras (`money`, `dates`, `csv`) têm testes unitários. Os fluxos principais rodam no Playwright em 390 px e 1440 px contra um backend simulado (`e2e/support/mock-api.ts`), com axe (WCAG 2.2 AA, claro e escuro), teclado, movimento reduzido e verificação de que a CSP não é violada em nenhuma tela.

<p align="right"><a href="#top">voltar ao topo</a></p>

## Deploy

O site é publicado no GitHub Pages pelo workflow `.github/workflows/deploy.yml`, a cada push na `main`: tipos, lint, testes, `npm audit`, build com `VITE_BASE_PATH=/CostTrack/` e cópia do `index.html` para `404.html` (o Pages não reescreve rotas; o app usa `HashRouter`).

Configuração única, no GitHub e no Supabase:

1. **Settings › Pages › Source:** GitHub Actions.
2. **Settings › Secrets and variables › Actions › Variables:** `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. A chave anônima é pública por natureza; a proteção real é o RLS. A `service_role` nunca entra aqui.
3. **Supabase › Authentication › URL Configuration:** *Site URL* e *Redirect URLs* com `https://ndelecrodev.github.io/CostTrack/` (e a mesma URL com `#/nova-senha`, usada na recuperação de senha).

O GitHub Pages não envia cabeçalhos HTTP, então a política de segurança de conteúdo (CSP) vai numa tag `<meta>` gerada no build, limitando conexões e imagens à URL do seu projeto Supabase. Limites conhecidos do Pages: sem `frame-ancestors` (proteção contra clickjacking) e sem cabeçalhos próprios; para uso interno o risco é baixo.

<p align="right"><a href="#top">voltar ao topo</a></p>

## Segurança

- Isolamento entre espaços garantido por RLS e funções no banco; toda tabela de dados tem `workspace_id`.
- Autorização por perfil avaliada no banco; a interface só esconde o que não se aplica.
- Sem telas de cadastro: as contas são criadas pelo proprietário no painel do Supabase.
- Sem `dangerouslySetInnerHTML`, sem segredos no repositório e exportação CSV protegida contra injeção de fórmula.
- Comprovantes em armazenamento privado, com links assinados de 1 hora.

<p align="right"><a href="#top">voltar ao topo</a></p>

## Roadmap

- [x] Base do repositório, licença e regras de contribuição
- [x] Base de interface, tema e navegação
- [x] Autenticação e espaços
- [x] Lançamentos e aprovações
- [x] Projetos, Visão geral e Portfólio
- [x] Relatórios e exportação
- [x] Administração
- [ ] Qualidade, acessibilidade e deploy
- [ ] Revisão de segurança

<p align="right"><a href="#top">voltar ao topo</a></p>

## Contribuindo

- Nada vai direto para a `main`: cada assunto novo tem uma branch própria (`feat/`, `fix/`, `chore/`, `docs/`, `refactor/`, `test/`, `ci/`) criada a partir da `main` e volta por Pull Request com merge por squash.
- Commits em inglês, curtos, no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/), por exemplo `feat(expenses): add bulk mark as paid`.
- O título da PR segue o mesmo padrão e é validado pelo CI. Antes de abrir: `npm run typecheck && npm run lint && npm test`.
- Cada merge na `main` atualiza um rascunho de release; publicá-lo cria a tag `vX.Y.Z`.
- Nada de segredos: apenas `.env.example` é versionado.

Os detalhes estão em [CONTRIBUTING.md](CONTRIBUTING.md).

<p align="right"><a href="#top">voltar ao topo</a></p>
