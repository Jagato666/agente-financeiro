# Agente Financeiro

[![CI - Build & Lint](https://github.com/Jagato666/agente-financeiro/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Jagato666/agente-financeiro/actions/workflows/ci.yml)

Aplicação web fullstack de **controle financeiro pessoal**, desenvolvida com React, TypeScript, Express, Prisma e PostgreSQL.

**Aplicação em produção:** https://agente-financeiro-zeta.vercel.app

---

## Funcionalidades

- **Dashboard interativo**
  - Resumo mensal: saldo disponível, receitas, despesas, resultado financeiro e taxa de poupança.
  - Comparativo automático com o mês anterior.
  - Gráficos de **Evolução patrimonial**, **Gráfico de investimentos** (com atalho *Ver mais* para a aba Investimentos), **Receitas x Despesas** e **Despesas por categoria**.
  - Seletor de período (**6 meses**, **12 meses** e **3 anos**) exibindo apenas os meses com movimentações e o mês anterior ao atual.
  - Painéis de **Últimas movimentações**, **Próximas contas a vencer** e **Minhas contas**.
- **Movimentações**
  - Cadastro, edição e exclusão de receitas e despesas com estorno automático no ledger das contas.
  - Data de pagamento personalizada, status (*Pendente*, *Paga/Recebida*, *Cancelada*) e despesas fixas recorrentes.
  - Anexo de comprovantes (imagem ou PDF).
  - Busca por descrição (insensível a acentos) e filtros por período, tipo, categoria e status.
- **Contas**
  - Gerenciamento de contas (corrente, poupança, dinheiro e investimento), com opção de **renomear**, **ativar/desativar** e **excluir**.
  - Criação automática da conta protegida **Investimentos**, sincronizada com aportes, rendimentos e resgates.
- **Metas financeiras**
  - Criação de metas com aportes e retiradas a partir de qualquer conta ativa.
  - Extrato individual por meta e sincronização bidirecional com as movimentações gerais (categoria automática **Metas**).
- **Investimentos**
  - Aportes com valor livre ou debitados de uma conta, registro e reset de rendimentos e resgates para conta de destino.
  - Gráfico consolidado de **Investimento total**, **Quanto foi investido** e **Quanto rendeu**, além da tabela detalhada por ativo.
- **Multi-login seguro (até 4 contas)**
  - Permite salvar até **4 logins** por navegador via sessão `httpOnly` no PostgreSQL.
  - Alternância rápida em 1 clique pelo botão **Alternar conta** na barra lateral, com isolamento completo de dados entre usuários.
  - Tela de logins salvos ao fazer logout, com opção de entrar direto ou remover logins salvos.

---

## Tecnologias e Arquitetura

| Camada | Tecnologias |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, CSS |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, Helmet, express-session |
| **Banco de dados** | PostgreSQL + Prisma ORM 6 (`connect-pg-simple` para sessões) |
| **Produção** | **Vercel** (frontend + proxy `/api/*` *first-party*) + **Render** (API) + **Neon** (PostgreSQL) |
| **CI** | GitHub Actions (`.github/workflows/ci.yml` — valida Prisma, TypeScript, ESLint e Vite Build) |

---

## Estrutura do Projeto

```text
.
├── .github/workflows/ci.yml   # Pipeline de CI (build + lint)
├── client/                    # Frontend React + Vite + vercel.json
├── server/                    # Backend Express + Prisma + migrations
└── render.yaml                # Blueprint de deploy do backend no Render
```

---

## Como Rodar Localmente

### Pré-requisitos
- Node.js 20+ (recomendado 22)
- PostgreSQL rodando localmente

### 1. Backend (`server/`)
```bash
cd server
npm install
```

Crie o arquivo `server/.env` com base em `server/.env.example`:
```env
NODE_ENV=development
PORT=3000
DATABASE_URL="postgresql://usuario:senha@localhost:5432/agente_financeiro"
SESSION_SECRET="uma-chave-secreta-com-pelo-menos-32-caracteres"
CORS_ORIGINS="http://localhost:5173"
```

Execute as migrations e inicie o servidor:
```bash
npx prisma migrate deploy
npm run dev
```

### 2. Frontend (`client/`)
Em outro terminal:
```bash
cd client
npm install
npm run dev
```

Acesse: http://localhost:5173
