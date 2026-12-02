# Revisão de segurança

Data: 01/12/2026 (atualizada com a revisão de logos e fotos) · Escopo: front-end (este repositório), política de conteúdo (CSP), pipeline de CI/deploy e o contrato com o banco (RLS, funções e storage do Supabase).

> Tudo o que roda no navegador é público, inclusive a anon key. A segurança real está no banco. Esta revisão separa o que foi **verificado por mim** do que **depende de uma checagem sua** no Supabase.

## Resumo

| Área | Resultado |
|---|---|
| Dependências (`npm audit`, produção e desenvolvimento) | 0 vulnerabilidades |
| Segredos no repositório e no histórico | nenhum encontrado (gitleaks no CI, mais varredura própria) |
| Padrões perigosos no código | nenhum (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `service_role`) |
| XSS | texto do banco aparece como texto; testado com 4 cargas em 6 campos |
| Injeção de fórmula (CSV e Excel) | protegida e testada |
| CSP | aplicada; sem violações em 12 telas e na exportação para Excel |
| Logos e fotos (envio, exibição, armazenamento) | revisado: tipo real do arquivo, recorte e recompressão no navegador, caminhos validados, sem SVG; regras do banco cobertas pelo script de sondagem |
| Isolamento entre espaços e papéis no banco | revisão das políticas feita; **testes reais contra o Supabase: ver a seção "Testes contra o banco real"** |

## 1. Dependências

- `npm audit` e `npm audit --omit=dev`: 0 vulnerabilidades. O job `security` do CI repete a auditoria a cada PR e toda segunda-feira.
- Uma vulnerabilidade moderada (`uuid`, trazida pelo `exceljs`) foi corrigida com `overrides: { uuid: ^11.1.1 }` no `package.json`.
- Versões atrás da última: React 18 (a 19 existe), TypeScript 6 (a 7 existe) e `@types`. Nenhuma tem aviso de segurança; atualizar é manutenção, não correção.

## 2. Segredos

- Só `.env.example` é versionado, com valores de exemplo. `.env*` está no `.gitignore`.
- Varredura do histórico inteiro por JWTs, `sb_secret_`, `sb_publishable_`, strings de conexão, senhas e e-mails pessoais: nenhum resultado. As ocorrências de `service_role` são concessões de papel nos scripts SQL e texto de documentação, nunca uma chave.
- gitleaks roda no CI com o histórico completo e está verde.
- O workflow de deploy usa apenas as *Variables* `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (a anon key é pública por natureza). Nenhum *secret* é necessário.

**Ponto de atenção (histórico de um repositório público).** Os scripts SQL do banco, as notas locais do agente e os hooks locais foram versionados nos primeiros commits e depois removidos. Continuam acessíveis no histórico. Não há chaves nem dados pessoais neles (verificado), mas o esquema, as políticas e os dados de demonstração ficam legíveis. Isso não enfraquece o RLS, mas se você quer o esquema privado, é preciso reescrever o histórico (força um `push --force` e invalida clones). **Não fiz isso**: é uma decisão sua.

## 3. Padrões perigosos

Busca em `src`, `e2e`, `index.html`, `public` e arquivos de configuração:

| Padrão | Ocorrências |
|---|---|
| `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` | 0 (e o ESLint proíbe `dangerouslySetInnerHTML`) |
| `eval(`, `new Function` | 0 no código do app (o zod chegou a sondar `eval`; ver seção 6) |
| `service_role` | 0 |
| `target="_blank"` sem `rel="noopener noreferrer"` | 0 (o único link externo, o do comprovante, tem os dois) |

## 4. XSS e injeção

- **React escapa todo texto.** Teste novo em `expenses.test.tsx`: descrição, fornecedor, projeto, categoria, autor e observações recebem `<img onerror>`, `<script>`, `<svg onload>` e uma fórmula. A tela mostra o texto literal, não cria nenhum elemento perigoso e nenhum código executa.
- **Fórmulas em CSV e Excel.** Células que começam com `=`, `+`, `-`, `@`, tab ou retorno ganham um apóstrofo (`guardFormula`), testado em `csv.test.ts`, `expenseRows.test.ts`, `excel.test.ts` e no registro de atividade.
- **Busca com PostgREST.** Os textos digitados na busca de lançamentos e do registro de atividade têm vírgula, parênteses, `%`, `_`, aspas e barra invertida neutralizados antes de entrar no filtro, para não alterar a consulta.
- **Comprovantes.** Validação no cliente (PDF, JPG, PNG, até 5 MB) e, no banco, o mesmo limite no bucket. Links assinados de 1 hora, sempre gerados sob demanda; o bucket é privado.

## 5. Contrato com o banco (revisão das políticas)

Li `03_policies.sql`, `04_storage.sql` e as funções de escrita. O que está bem desenhado:

- Tudo é revogado de `anon` e `authenticated` e só o necessário é concedido de volta; RLS ligado em todas as tabelas.
- Permissões **por coluna**: o app não consegue gravar `status`, aprovação, exclusão ou `workspace_id` de um lançamento por PATCH; só por RPC e gatilhos. `workspaces` e `workspace_members` não têm escrita direta.
- Chaves compostas impedem lançamento de um espaço apontando para projeto ou categoria de outro.
- Funções `security definer` fixam `search_path = ''`.
- Storage: ler e enviar exigem ser membro (ou gestor/admin) do espaço do caminho **e** que o lançamento exista naquele espaço.

Observações (não são falhas, mas você deve saber):

1. **Um administrador único aprova o próprio pedido.** É regra declarada: com mais de um admin ativo, ninguém aprova o próprio. Se o espaço tem só um admin, não há quem mais aprove.
2. **`set_expense_paid` vale para qualquer lançamento do espaço** quando o papel é gestor ou admin (não só os que a pessoa criou). Isso só alterna "a pagar" e "pago"; não passa por cima de aprovação.
3. **O e-mail informado em "Adicionar pessoa" revela se a conta existe**, mas só para administradores do espaço, que já são pessoas de confiança.
4. **O dono vê todos os espaços e perfis** (resgate). Quem tem a conta de proprietário tem acesso total; proteja-a com senha forte e, se possível, com autenticação em dois fatores no Supabase.

## 6. CSP e cabeçalhos

- Política (meta no `index.html` gerado no build): `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: <seu projeto>; font-src 'self'; connect-src 'self' <seu projeto>; object-src 'none'; base-uri 'self'; form-action 'self'`.
- Scripts só do próprio site; o script do tema é um arquivo (`theme-init.js`). `'unsafe-inline'` existe só em estilos, porque o React usa atributos `style`.
- O zod tentava usar `eval` e a CSP registrava violação (inofensiva, mas ruidosa). Corrigi com `public/zod-init.js`, que desliga essa sonda antes de qualquer módulo. Teste de ponta a ponta confirma **zero violações em 12 telas** e que a exportação para Excel continua funcionando.
- **Limites do GitHub Pages:** sem cabeçalhos HTTP, não há `frame-ancestors` (proteção contra clickjacking), HSTS próprio nem `X-Content-Type-Options`. Para uso interno o risco é baixo; se importar, hospedar em um serviço com cabeçalhos (Cloudflare Pages, Vercel).

## 7. Sessão e autenticação

- PKCE, sem telas de cadastro, recuperação de senha com resposta idêntica exista ou não a conta, "Sair em todos os dispositivos" (`signOut` global) e troca de senha com reautenticação.
- **Sessão por inatividade de 8 h não é imposta pelo código do app.** Ela depende da configuração do Supabase (Authentication › Sessions › *Inactivity timeout*, disponível em planos pagos). Se o seu plano não tem, a sessão dura até o token de atualização expirar. **Confira isso no painel.**
- A senha nova exige 10 caracteres, letra e número.

## 8. Testes contra o banco real

_Pendente: depende de contas de teste e é executada por você, com `scripts/security-probe.mjs` (ver `scripts/` e o passo a passo na PR). As senhas ficam só no seu `.env.security`, ignorado pelo git, e nunca aparecem na saída._

## 9. Logos e fotos (revisão feita junto com o recurso)

Escopo: bucket público `avatars`, colunas `logo_path` e `profiles.avatar_path`, função `set_workspace_logo` (`06_images.sql`) e o código de envio e exibição.

**No navegador (verificado por testes unitários e de ponta a ponta)**
- O arquivo é conferido pelos **primeiros bytes** (PNG, JPG ou WebP). O nome e o tipo declarado não valem: um SVG ou HTML renomeado para `.png` é recusado antes de qualquer envio.
- Limites: 8 MB de entrada, no mínimo 32 × 32 e no máximo 50 milhões de pixels (evita imagens-bomba).
- A imagem é **redesenhada num canvas** em 256 × 256 e reexportada (WebP ou PNG). Isso descarta metadados (EXIF, localização) e qualquer conteúdo embutido; o que sobe é sempre uma imagem limpa de poucos KB.
- Os nomes dos arquivos são novos a cada envio (`upsert: false`): nada é sobrescrito e não há cache velho. O arquivo anterior é apagado em seguida; se o banco recusar a troca, o arquivo novo também é apagado.
- A exibição só monta um endereço de imagem para caminhos no formato `workspaces|users/<uuid>/<arquivo>`, sempre sobre a origem do seu projeto. Qualquer outro valor (URL externa, `../`, `javascript:`) vira iniciais. A tag `<img>` usa `referrerpolicy="no-referrer"` e `alt` vazio.
- A CSP já permite imagens só da origem do projeto; nenhuma mudança foi necessária e nenhum `blob:` é usado na exibição.

**No banco (conferido na leitura do SQL; o script de sondagem agora também ataca essas regras)**
- Só o administrador do espaço (ou o proprietário) envia a logo; cada pessoa só envia para a própria pasta; nada fora de `workspaces/` e `users/`.
- O bucket aceita só PNG, JPG e WebP, até 1 MB (SVG e HTML são recusados pelo próprio Storage).
- `logo_path` só é gravado pela função `set_workspace_logo`, que valida permissão e que o caminho pertence ao espaço; `avatar_path` só pelo dono da linha, e uma restrição (`check`) impede apontar para a pasta de outra pessoa.
- Não há política de leitura, portanto **ninguém consegue listar** o bucket; o acesso é só por link direto.

**Riscos aceitos**
- **Imagem pública por link.** Quem tiver o endereço exato vê a imagem. Os nomes contêm um id aleatório e um carimbo de tempo, e o conteúdo é só logo e foto. Não envie nada sensível.
- **Arquivos órfãos.** Se o navegador fechar entre o envio e a limpeza, sobra um arquivo de poucos KB no bucket. Não há risco de acesso a outros dados.

## 10. Pipeline

- Ações do GitHub fixadas por SHA; permissões mínimas (`contents: read`; só o job de publicação tem `pages: write` e `id-token: write`).
- `persist-credentials: false` no checkout.
- Deploy só da `main`, com testes, lint, tipos e `npm audit` antes do build.
- Falta configurar as *Variables* do repositório (ver README); sem elas o deploy falha com uma mensagem clara em vez de publicar um site quebrado.

## O que ficou de fora

- Teste de penetração externo, análise de força bruta no login (depende dos limites do Supabase Auth) e revisão do e-mail transacional do Supabase (SMTP, modelos).
- Reescrita do histórico (seção 2).
- Auditoria de acessibilidade com tecnologias assistivas reais (só automática e teclado).
