<p align="center">
  <img src="public/logo-mark.svg" alt="AI Command Hub logo" width="80" />
</p>

<h1 align="center">AI Command Hub</h1>

<p align="center">
  <strong>Stop prompting one chatbot. Command a whole AI team.</strong><br />
  1 Overseer · 16 specialist agents · you in control
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-database-4169E1?logo=postgresql&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white" />
</p>

---

## What is AI Command Hub?

AI Command Hub is the control room for your AI workforce. Give it a goal and an **Overseer** agent plans the work, hands it to specialist agents, runs it and reports back. You steer, and nothing that costs money or reaches customers happens without your approval.

### How it works

1. **Tell it the goal.** Describe the business or project and what success looks like. "10 paying clients in 3 months" is enough.
2. **The Overseer takes charge.** It breaks the goal into tasks, hands them to the right specialists, runs them and keeps the loops turning.
3. **You steer and approve.** Read the briefing, give a nudge in chat, and approve only the moments that involve money, contracts or customers.

---

## Features

| | Feature | What it does |
|---|---|---|
| 👑 | **Overseer** | Reviews every task, loop and note, picks the strategy, creates and prioritises the work, runs it, then briefs you. |
| 👥 | **16 specialist agents** | Strategist, researchers, copywriter, financial modeller, legal, marketing, sales, product, engineering, QA, design and more. You can configure each one. |
| 🔁 | **Loops** | Repeating review and research cycles with a stop condition, a budget cap and a full run history. |
| 📌 | **Shared Blackboard** | Every output is posted where every other agent can read it, so agents build on each other's work. |
| 🛡️ | **Hard approval gates** | Spending, contracts, company registration, financial decisions, publishing and customer contact always wait for your yes. |
| 🧠 | **Long-term memory** | Decisions, facts and lessons are saved, searchable and pinnable. |
| 🧩 | **Any model, per agent** | Pick from hundreds of models through OpenRouter and switch any agent to a cheaper one, with automatic fallback. |
| 💷 | **Cost controls** | Budget caps per agent, per loop and overall, with usage tracked in pounds. |
| 📰 | **Plain-English briefings** | What's happening, what you need to know and what you need to do. |

### The agent team

| Agent | Role | Agent | Role |
|---|---|---|---|
| 🧠 Overseer | Chief AI Coordinator | 📊 Data Analyst | Data Analysis |
| 🎯 Business Strategist | Strategic Planning | 💰 Financial Modeller | Financial Planning |
| 🔍 Market Researcher | Market Intelligence | ✍️ Copywriter | Content Writing |
| 👥 Customer Researcher | Customer Insights | 📣 Marketing Strategist | Marketing |
| 📦 Product Manager | Product Strategy | 📈 SEO/Content Agent | SEO & Content |
| 🤖 AI Engineer | AI/ML Development | 🤝 Sales/Outreach Agent | Sales |
| 💻 Software Engineer | Software Development | ⚖️ Legal/Compliance | Legal Review |
| 🎨 UX/UI Designer | Design | 📋 Operations/PM | Project Management |
| 🔎 QA/Tester | Quality Assurance | | |

### Dashboard pages

Hub · Live work · Chat · Tasks · Agents · Loops · Blackboard · Briefing · Approvals · Action needed · Business · Memory · Instructions · Usage · LLM Hub · Tool Hub · Settings

---

## Tech stack

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router) with React 19 and TypeScript
- **Database:** PostgreSQL via [Prisma](https://www.prisma.io/) ORM
- **Auth:** [NextAuth.js (Auth.js) v5](https://authjs.dev/) with email and password (bcrypt)
- **UI:** Tailwind CSS, Radix UI, shadcn/ui, Lucide icons, Framer Motion
- **Charts:** Recharts, Chart.js, Plotly, ECharts
- **AI:** Abacus.AI built-in LLM API, plus optional [OpenRouter](https://openrouter.ai/) models

---

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) **20.9 or newer**
- [Yarn](https://yarnpkg.com/)
- A **PostgreSQL** database (local, or hosted on Neon, Supabase, Railway, etc.)
- An **Abacus.AI API key**, and optionally an OpenRouter API key

### 1. Clone the repo

```bash
git clone https://github.com/dangreyt1234-dotcom/AI-Command-Hub.git
cd AI-Command-Hub
```

### 2. Install dependencies

```bash
yarn install
```

### 3. Set up environment variables

Create a `.env` file in the project root:

```env
# PostgreSQL connection string
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"

# Auth (generate a secret with: openssl rand -base64 32)
NEXTAUTH_SECRET="your-long-random-secret"
NEXTAUTH_URL="http://localhost:3000"

# Built-in AI model access
ABACUSAI_API_KEY="your-abacus-ai-api-key"

# Optional: comma-separated user IDs allowed to use owner connectors
CONNECTOR_OWNER_USER_IDS=""
```

> ⚠️ Never commit your `.env` file. It is already listed in `.gitignore`.

### 4. Set up the database

> **Note:** `prisma/schema.prisma` contains a hard-coded `output = "..."` path in the `generator client` block. Delete that line before running the commands below so the Prisma client is generated in the default location.

```bash
npx prisma generate
npx prisma db push
npx prisma db seed     # optional: loads starter data
```

### 5. Run the app

```bash
yarn dev
```

Open [http://localhost:3000](http://localhost:3000), create an account and open your command centre.

### Available scripts

| Command | Description |
|---|---|
| `yarn dev` | Start the development server |
| `yarn build` | Build for production |
| `yarn start` | Run the production build |
| `yarn lint` | Run ESLint |

---

## Project structure

```
AI-Command-Hub/
├── app/                 # Next.js App Router
│   ├── api/             # API routes (agents, tasks, loops, chat, approvals, memory…)
│   ├── dashboard/       # Command-centre pages
│   ├── login/ signup/   # Auth pages
│   └── page.tsx         # Landing page
├── components/          # UI components (dashboard, landing, layouts, ui, viz)
├── hooks/               # React hooks
├── lib/                 # Core logic: LLM calls, agents, approvals, secrets, tools
├── prisma/              # Database schema
├── public/              # Static assets (logo, icons, charts library)
├── scripts/             # Seed and smoke-test scripts
├── types/               # TypeScript type extensions
└── auth.ts              # NextAuth configuration
```

---

## Using your own AI models

Built-in models run through the Abacus.AI API. To use other models:

1. Go to **Tool Hub → OpenRouter** in the dashboard and save your OpenRouter API key. Keys are stored encrypted.
2. In **LLM Hub**, assign any OpenRouter model to any agent.
3. If the built-in credits run out or hit a rate limit, calls automatically fall back to your chosen OpenRouter model.

---

## Safety and approvals

Agents **cannot** take these actions without your explicit approval:

- 💳 Spending money
- 🏢 Registering companies
- 📝 Signing contracts
- 💹 Making financial decisions
- 📢 Publishing public claims
- 📧 Contacting customers at scale
- 🔐 Accessing sensitive data

Every request appears on the **Approvals** page, where you can approve, reject or ask for changes.

---

<p align="center">Built by <strong>DGT Destination</strong> · Heathfield, East Sussex, UK</p>
