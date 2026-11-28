# Gestão de Concursos

Aplicação para planejar eventos, cadastrar locais e espaços, escalar equipes e acompanhar a operação. O documento de requisitos de referência está em `documentos/01-requisitos-concurso.md` no repositório de especificações.

## Executar com Docker

1. Copie `.env.example` para `.env`, gere uma chave com `openssl rand -hex 32` e configure `JWT_SECRET`. Preencha `MASTER_EMAIL` e `MASTER_PASSWORD` com as credenciais iniciais do perfil master.
2. Configure os dados SMTP para enviar senhas provisórias de coordenadores, avisos de pagamento e comprovantes por e-mail.
3. Execute `docker compose up -d --wait`. O comando aguarda o banco, a API e a interface ficarem prontos; na primeira inicialização, o Angular pode levar alguns segundos para compilar.

A interface fica em `http://localhost:4200`, a API em `http://localhost:3000/api/v1` e o PostgreSQL na porta `5433` do host. O backend executa `prisma db push` ao iniciar, aplicando o schema atual.

O cadastro público de coordenadores está desativado. Entre com a conta master, abra **Administração** e use **Cadastrar coordenador** para informar nome, e-mail e mensalidade (use valor 0 para plano VIP). No plano mensal, a primeira cobrança pendente é criada automaticamente. A senha provisória é enviada ao e-mail cadastrado e deve ser trocada no primeiro acesso. Se o SMTP falhar, corrija a configuração e use **Enviar senha provisória** no cadastro. O backend recusa iniciar com um `JWT_SECRET` ausente, curto ou igual aos valores de exemplo.

O perfil master é provisionado na inicialização da API e, no primeiro login, deve trocar o e-mail inicial e criar uma senha com pelo menos 12 caracteres. Depois de concluir a troca, remova `MASTER_PASSWORD` do `.env` e recrie o backend; a conta existente não será recriada nem terá a senha redefinida. O master gerencia coordenadores, valores e cobranças mensais, confirma pagamentos, inativa acessos, concede ou revoga o plano VIP, consulta logs e vê seu próprio perfil, mas não acessa dados, telas ou operações dos eventos. Os logs guardam metadados de auditoria, sem o conteúdo das requisições ou dados dos eventos. A cobrança é registrada manualmente; não há integração com gateway. A regra de acesso exige um plano mensal com valor definido e pagamento válido. Vencido o período ou sem plano mensal, o coordenador fica restrito ao perfil e às informações de cobrança para regularização; o acesso é restabelecido após o master registrar o pagamento. O plano VIP é gratuito enquanto o master o mantiver ativo e dispensa cobranças. Coordenadores consultam as cobranças no perfil e podem solicitar exclusão da conta. A exclusão de participante pelo coordenador remove seus vínculos dos eventos desse coordenador e apaga a conta quando não houver outros vínculos.

Se a porta PostgreSQL estiver ocupada, altere `POSTGRES_PORT` no `.env`. Os dados ficam no volume `concursos-data`.

## Funções implementadas

- Login por e-mail e senha, criação administrativa de coordenadores pelo master e troca obrigatória da senha provisória no primeiro acesso.
- Perfil master com administração de coordenadores, mensalidades mensais manuais, status de pagamento, ativação/inativação, solicitações de exclusão e logs de requisições.
- Cadastro e edição de eventos com horários, contato do local, pagamento previsto e dados de treinamento online.
- Perfil próprio com telefone e chave Pix tipada, validação básica e cópia da chave.
- Locais, observações, andares, espaços, dimensionamento, funções e alocações múltiplas com horário de chegada.
- Designação de assistentes por evento. Assistentes não recebem e-mail ou Pix dos participantes.
- Checklist independente por evento, com criação, edição, exclusão e conferência.
- Histórico de participação, presença e pagamento por evento. E-mails de pagamento e credenciais usam SMTP e falhas ficam registradas para reenvio.
- Operação de malotes com processos separados de recebimento das provas e envio ao correio, incluindo fotos, ocorrências, visualização detalhada e edição após a conferência de envio.
- Impressão da escala pela função de impressão do navegador, que pode salvar como PDF.

## Dependências e validação

Os manifests e arquivos lock ficam em `frontend/` e `backend/`. Docker usa `npm ci` para instalar exatamente as versões registradas.

Para validar localmente:

```bash
cd backend && npm ci
DATABASE_URL='postgresql://concursos:concursos@localhost:5433/concursos?schema=public' npx prisma generate
JWT_SECRET=local-development-secret-change-me npm run build
cd ../frontend && npm ci
npx ng build --optimization=false
```

O build frontend com otimização padrão tenta incorporar fontes do Google durante o build; em ambientes sem acesso à internet, use `--optimization=false`.

## Requisitos ainda pendentes

O login e a verificação de identidade Google ainda não estão integrados; a alteração de e-mail também não exige uma confirmação separada. O cadastro de evento ainda não usa o Stepper Material com formulários reativos. Upload de manuais PDF, campos personalizados do evento, RSVP automático um dia antes, confirmação de presença por link e tarefas específicas de WhatsApp ainda precisam de implementação. O envio de e-mail depende de SMTP configurado no `.env`.
