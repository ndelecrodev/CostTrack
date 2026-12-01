## O que mudou

<!-- Resumo objetivo da mudança. -->

## Por quê

<!-- Motivação, issue relacionada (Closes #N / Refs #N) e marco do projeto, se houver. -->

## Como testar

<!-- Passo a passo para validar, incluindo comandos e usuários de teste usados. -->

## Riscos

<!-- Impacto em dados, regras do banco, compatibilidade, segurança. Plano de rollback. -->

## Capturas de tela (se houver UI)

<!-- Antes/depois; telas em 390 px e 1440 px; temas claro e escuro. -->

## Checklist de pronto

- [ ] `npm run typecheck`, `npm run lint` e `npm test` passam
- [ ] Toda query key e todo insert levam o `workspace_id` do espaço atual
- [ ] Nenhuma regra de negócio duplicada no front: o status vem do banco
- [ ] Acessibilidade verificada (teclado, foco visível, contraste, claro e escuro) em mudanças de UI
- [ ] Estados de interface completos: carregando, vazio, erro, sem permissão
- [ ] Nenhum segredo, dado real ou `dangerouslySetInnerHTML` no código
- [ ] Título da PR segue Conventional Commits (`tipo(escopo): descrição em minúsculas`)
