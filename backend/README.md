# API de Gestão de Concursos

Backend em NestJS e TypeScript com PostgreSQL e Prisma. Use Node.js 22, como na imagem Docker do projeto.

## Executar com Docker

Siga a [configuração do projeto](../README.md#executar-com-docker) na raiz do repositório. O Compose usa o `.env` da raiz, prepara o banco e inicia o backend em modo de desenvolvimento. A raiz [localhost:3000](http://localhost:3000/) responde ao healthcheck e as rotas da API usam o prefixo `/api/v1`.

## Executar o backend localmente

1. Dentro de `backend/`, copie `.env.example` para `.env`. Configure `DATABASE_URL` com as credenciais do PostgreSQL e gere `JWT_SECRET` com `openssl rand -hex 32`. Para o primeiro acesso a uma base nova, configure também `MASTER_EMAIL` e `MASTER_PASSWORD`.
2. Use um banco de desenvolvimento preparado pelo Compose. A porta padrão do PostgreSQL no host é 5433. Se a API do Compose estiver ativa, pare apenas o serviço `backend` antes de usar a porta 3000.
3. Execute os comandos abaixo no diretório `backend/`.

```sh
npm ci
npm run prisma:generate
npm run start:dev
```

As variáveis das integrações com SMTP e Evolution API estão em `.env.example`. Preencha as correspondentes às funcionalidades usadas. Mantenha os segredos no ambiente local.

## Compilar e testar

```sh
npm run build
npm test
```

O comando de testes compila a API e executa Jest em série. Os testes HTTP usam uma porta local aleatória, uma chave efêmera e operações simuladas de persistência. A inicialização do Prisma e as tarefas periódicas ficam desativadas durante os testes. Ao alterar intencionalmente um endpoint, revise também o contrato em `tests/routes.json` e a documentação em `../docs/`.

## Organização

O projeto segue a [estrutura por camadas da fábrica](../../Minha-Fabrica-Software/.agents/skills/padroes-backend-nestjs.md#camadas). Em `src/`, `main.ts` inicia o servidor e `app.ts` registra os providers, controllers, CORS, validação global e prefixo.

| Diretório | Responsabilidade |
| --- | --- |
| `config/` | Ambiente, conexão, JWT, SMTP e integrações |
| `routes/` | Prefixos e decoradores HTTP por domínio |
| `controllers/` | Parâmetros, DTOs, guards e respostas HTTP |
| `services/` | Regras de negócio, integrações e coordenação das transações |
| `repositories/` | Operações Prisma com o cliente compartilhado ou transacional |
| `middlewares/` | Guards de sessão e webhook, interceptor de auditoria |
| `models/` | DTOs, validações e tipos de domínio |
| `utils/` | Funções auxiliares reutilizáveis |

O schema, as migrações e os scripts de preparação do banco permanecem em `prisma/`. Para alterar uma operação transacional, passe o cliente da própria transação a todas as consultas que participam dela.

## Atualização do histórico de eventos

A [migração de integridade](prisma/migrations/20261214190000_event_integrity/migration.sql) acrescenta as decisões de presença, o histórico financeiro, a função de assistente e os campos de revisão de malotes. Em instalações com controle de migrações Prisma, aplique as migrações pendentes antes de iniciar a versão nova. O Compose de desenvolvimento já usa `prisma db push` com o schema atualizado. Não aplique o SQL manualmente em uma base já sincronizada por esse fluxo.

A migração não calcula pagamentos antigos a partir de valores atuais nem atribui funções a assistentes anteriores. O relatório identifica valores ausentes e o coordenador pode definir a função em Equipe. Corrigir um malote exige `correctionReason` e a identificação da versão vigente. A operação cria um novo registro. Novos convites exigem `functionId`. Links antigos válidos continuam sujeitos ao estado do evento.

Após compilar, rode `node --test tests/event-integrity.integration.cjs` com `TEST_DATABASE_URL` apontando para um PostgreSQL local descartável com o schema atualizado. O teste cria contas e eventos fictícios e deixa os registros nessa base. A suíte regular continua disponível por `npm test`.

## Conferência de sacolas

Aplique a [migração de volumes](prisma/migrations/20261219010000_mailbag_volumes/migration.sql) antes de atualizar a API. O histórico antigo conserva a foto original e usa o número de malotes cadastrados como total de uma etapa já iniciada.

Nos POSTs de recebimento (`/events/:id/mailbags`) e envio (`/events/:id/mailbags/:bagId/close-check`), envie `labelId` no formato `NNN/TTT` da etapa, com 1 ≤ NNN ≤ TTT ≤ 999, `sealStatus`, `photoData` (etiqueta), `sealPhotoData` (lacre) como imagens distintas em data URL base64 e `visualConfirmed: true`. Informe `observation` quando o estado do lacre divergir. O envio aceita `occurrence` e seu total não pode superar o recebido. O GET mantém a etiqueta de entrada em `labelId` e retorna o código de cada conferência em `checks[].volumeCode`. A correção preserva o código e quaisquer fotos omitidas.

### Reinício de malotes

Aplique a [migração de arquivamento](prisma/migrations/20261219020000_mailbag_restart/migration.sql). O contrato de reinício está em [Malotes](../docs/malotes.md).

## Cadastro de participantes

O endpoint público `POST /api/v1/auth/participant-registrations` recebe `name`, `email`, `cpf`, `phone`, `password` e `coordinator` (e-mail do coordenador ou identificador do link de cadastro). Responde 202 para uma solicitação pendente, inclusive se o mesmo coordenador já tiver recebido o pedido daquele e-mail. Para contas existentes, a API verifica a senha atual e preserva os dados da conta. Para novas contas, o pedido armazena apenas o hash bcrypt da senha. Na aprovação, a API copia esse hash para a conta. Tanto a aprovação quanto a rejeição removem o hash do pedido. Pedidos antigos sem senha exigem recuperação por WhatsApp após a aprovação.

Participantes sem designação de assistente têm acesso limitado ao próprio perfil, troca de senha e solicitação de exclusão. O cadastro e a atualização da chave Pix usam `PATCH /api/v1/users/me`. A recuperação envia uma senha de uso único pelo WhatsApp do titular, válida por 15 minutos. O login com ela exige a troca de senha antes de acessar o perfil. As configurações antigas de formulários externos não são mais consultadas.
