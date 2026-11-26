# Gestão de Concursos

Aplicação inicial para gestão operacional de concursos, baseada nos requisitos em `documentos/01-requisitos-concurso.md`.

## Stack

- API: NestJS, Prisma e PostgreSQL
- Interface: Angular
- Autenticação: JWT com hash bcrypt de senhas

## Iniciar a base de dados

```bash
docker compose up -d
```

## Iniciar a API

```bash
cd backend
cp .env.example .env
# configure DATABASE_URL e JWT_SECRET
npm install
npx prisma generate
npx prisma migrate dev --name initial
npm run start:dev
```

API em `http://localhost:3000/api/v1`; documentação interativa e integração de e-mail ainda não foram adicionadas. A primeira conta criada em `POST /api/v1/auth/register` recebe o perfil de coordenador. O cadastro público fecha após essa configuração inicial.

## Iniciar a interface

```bash
cd frontend
npm install
npm start
```

Interface em `http://localhost:4200`.

## Estado desta versão

Inclui autenticação inicial, cadastro de eventos, agenda pessoal, indicadores de eventos realizados/futuros/faltas, painel de dimensionamento por espaço, andamento do checklist e faltas por evento. O modelo persistente prevê locais, andares, espaços, funções, pagamentos e alocações.

Os fluxos de gestão de participantes, cadastro de espaços pela interface, upload/armazenamento de manuais e fotos, envio de e-mail/WhatsApp, login Google, pagamentos, exportação PDF e operação de malotes ainda precisam de implementação e configuração dos serviços correspondentes. O dashboard de participante e as consultas operacionais respeitam o escopo individual; os endpoints restantes devem manter essa autorização ao serem adicionados.
