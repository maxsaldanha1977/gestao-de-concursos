# Padrões de desenvolvimento de Gestão de Concursos

Este projeto segue os padrões da Minha Fábrica de Software. Antes de implementar ou revisar uma mudança, leia o [índice de padrões](../Minha-Fabrica-Software/AGENTS.md) e consulte os perfis e guias das áreas afetadas. Os caminhos `.agents/` do índice são relativos ao repositório da fábrica.

Use os requisitos e contratos de Gestão de Concursos, o código existente e as instruções específicas deste projeto para aplicar os padrões à tarefa. Consulte mais de uma área quando a mudança atravessar camadas.

Mantenha o repositório da fábrica ao lado deste checkout para que os caminhos relativos funcionem.

## Frontend Angular

Ao criar ou alterar formulários, siga as [regras obrigatórias de formulários da fábrica](../Minha-Fabrica-Software/.agents/skills/padroes-frontend-angular.md#regras-obrigatórias-de-formulários) em páginas, painéis e modais.

Siga a [estrutura MVVM da fábrica](../Minha-Fabrica-Software/.agents/skills/padroes-frontend-angular.md#mvvm). Organize telas, modelos, integrações e rotas em `frontend/src/app/features/<domínio>/`. Use `core/` para infraestrutura e layout e `shared/` para recursos reutilizáveis. Preserve os links públicos de convite e presença e o carregamento sob demanda ao alterar a navegação.

## Backend NestJS

Aplique a [estrutura por camadas da fábrica](../Minha-Fabrica-Software/.agents/skills/padroes-backend-nestjs.md#camadas). Consulte o [guia local do backend](backend/README.md) para execução, responsabilidades e testes. Preserve os contratos HTTP e o escopo das transações Prisma.
