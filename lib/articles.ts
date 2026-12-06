// Static blog articles shipped with the site. Merged into /blog alongside HeyCatch and dashboard posts.
export interface Article {
  slug: string;
  title: string;
  excerpt: string;
  date: string; // YYYY-MM-DD
  readTime: string;
  body: string;
}

const ARTICLES: Article[] = [
  {
    slug: 'agent-team-vs-single-chatbot-comparison',
    title: 'AI Agent Team vs Single Chatbot: What Solo Founders Actually Need in 2026',
    excerpt: 'A single chatbot is a copilot. An agent team is an operations layer. Here is how to tell the difference before you buy.',
    date: '2026-12-05',
    readTime: '6 min read',
    body: `
<p>Most solo founders start with a single AI chatbot. You open a window, type a question, get an answer, and copy the useful bits into your own documents. It works, and for many jobs it is all you need. But as the business grows, a different question appears: should one assistant still be doing everything, or do you need a team of specialised agents working together? This article compares the two approaches on the things that actually matter when you run a business on your own.</p>

<h2>What a single chatbot is</h2>
<p>A single chatbot is one model, one conversation and one context. You drive it. Every task starts with you explaining the background, and every result comes back to you to judge, edit and act on. Think of it as a very capable copilot: it sits beside you and helps with whatever is in front of you right now.</p>
<p>Its strengths are simplicity and control. Nothing happens unless you ask, you can see every step, and the cost is usually predictable. Its weakness is that you remain the bottleneck. The chatbot does not remember last week's decisions unless you paste them in, it does not split a large job into parts, and it cannot work on three things at once while you are on a sales call.</p>

<h2>What an agent team is</h2>
<p>An agent team is a group of specialists (for example a researcher, a copywriter, a financial modeller and a QA checker) coordinated by an overseer. The overseer breaks a goal into tasks, hands each task to the right specialist, reviews the results and keeps a shared memory of the business. Well-designed systems add approval gates, so anything that spends money, contacts customers or makes a public claim waits for you to say yes.</p>
<p>The strength here is leverage. Work runs in parallel, context is kept between tasks, and the output of one specialist can feed the next. The weakness is that there is more to set up and more to supervise: you need clear goals, sensible budget caps and the discipline to review what comes back.</p>

<h2>Comparing the two</h2>
<h3>Scope</h3>
<p>A chatbot is best for single, well-defined jobs: draft this email, explain this clause, tidy this spreadsheet formula. An agent team is better for multi-step work that crosses disciplines, such as researching a market, drafting positioning, building a simple forecast and checking the result for risks.</p>

<h3>Cost</h3>
<p>A chatbot's cost scales with how much you use it, and you are present for all of it. An agent team can use more AI calls per goal because several specialists are working, so spending limits matter. Look for per-agent and daily caps you can change yourself, and clear reporting of what each run cost.</p>

<h3>Risk</h3>
<p>With a chatbot, the main risk is that you act on a wrong answer. With an agent team, the risk is that something acts without you. That is why approval gates are not optional extras. A good system makes the agents propose and you decide on anything involving money, contracts, customers or public statements.</p>

<h3>Control</h3>
<p>A chatbot gives you total control at the cost of your time. An agent team gives you back time, and you keep control through priorities, budgets, approvals and a visible log of what each agent did and why.</p>

<h2>Which one does a solo B2B SaaS founder need?</h2>
<p>If your week is mostly one-off questions and you enjoy doing the work yourself, a single chatbot is enough, and you should not pay for complexity you will not use.</p>
<p>If you find yourself repeating the same multi-step processes (onboarding clients, researching prospects, preparing weekly reports, drafting content and then checking it), you are already acting as the overseer of an invisible team. In that case an agent team is worth it, provided it gives you three things: approval before anything risky happens, budget caps you control, and a clear record of the work done.</p>
<p>Our recommendation is to start by listing the five tasks that took most of your time last month. If most are single questions, stay with a chatbot. If most are repeatable processes with several steps, move those processes to an agent team and keep yourself as the person who approves the final step.</p>
`,
  },
  {
    slug: 'how-to-automate-client-onboarding-for-solo-b2b-saas',
    title: 'How to Automate Client Onboarding for a Solo B2B SaaS (Without Hiring)',
    excerpt: 'Onboarding eats hours every week. A repeatable agent pipeline can cut it to minutes. A practical setup guide.',
    date: '2026-12-04',
    readTime: '7 min read',
    body: `
<p>When you run a B2B SaaS on your own, every new client is good news and a new block of admin. Welcome emails, setup calls, account configuration, sharing documents, chasing missing information: it adds up quickly, and it is the kind of work that is easy to put off and costly to get wrong. You do not need to hire to fix this. You need a repeatable process, and AI agents are well suited to running one. Here is a practical five-step approach.</p>

<h2>1. Map the manual onboarding tasks</h2>
<p>Before automating anything, write down exactly what happens today from the moment a client signs to the moment they are using your product without help. Do it from your last two or three real onboardings rather than from memory of how it should work.</p>
<p>Typical steps include sending a welcome message, collecting company details and billing contacts, creating the account, gathering any data the client needs to import, booking a kick-off call, writing up notes from that call, sending a getting-started guide and following up a week later. Note who does each step (almost certainly you), what information it needs and roughly how long it takes.</p>

<h2>2. Pick the three most repetitive tasks</h2>
<p>Not everything should be automated at once. Look down your list for the tasks that are the same every time, rely on information you already have, and do not need your personal judgement. Good candidates are usually:</p>
<ul>
<li>drafting the personalised welcome email from the details in the signed order;</li>
<li>turning kick-off call notes into a clear summary and action list;</li>
<li>preparing the follow-up check-in message based on what the client has and has not done.</li>
</ul>
<p>Leave relationship-heavy steps, such as the kick-off call itself, with you.</p>

<h2>3. Assign each task to a specialist agent</h2>
<p>Give each chosen task to one agent with a narrow, clearly written job. For example, a copywriter agent drafts welcome and follow-up emails in your tone of voice and in British English; an operations agent turns call notes into a summary, a checklist and next steps; and a QA agent checks each draft against your onboarding checklist for missing details, wrong names or promises you do not make.</p>
<p>Give the agents the context they need: your onboarding checklist, a short description of your product, your standard terms and two or three examples of emails you were happy with. The more specific the instructions, the less editing you will do afterwards.</p>

<h2>4. Add an approval gate before anything reaches the client</h2>
<p>This is the step that makes automation safe. Nothing an agent writes should go to a client automatically. Instead, every draft lands in an approvals inbox where you can approve it, ask for changes or reject it. Approving should take seconds, because the work has already been done and checked.</p>
<p>This also helps with your obligations in the UK. Personal data about client staff falls under UK GDPR, so keep the agents working only with the information they need, avoid pasting sensitive data into tools you have not vetted, and make sure your privacy notice reflects how you handle client information. If any message could amount to a contractual commitment, it should always be reviewed by you.</p>

<h2>5. Measure the time saved</h2>
<p>Automation is only worth keeping if it saves real time. For the next few onboardings, note how long each of the three tasks takes you now, including review time, and compare it with your notes from step one. Also track quality: how often you had to rewrite a draft, and whether clients asked fewer clarifying questions.</p>
<p>If a task still takes nearly as long because you keep rewriting the output, improve the agent's instructions or examples rather than giving up. If a task is now consistently quick and accurate, consider moving the next most repetitive step from your list into the pipeline.</p>

<h2>Keep the human parts human</h2>
<p>The goal is not to remove you from onboarding. It is to remove the copy-and-paste work so your time goes on the parts clients actually value: understanding their needs, answering hard questions and making them feel looked after. A simple pipeline of three agents with an approval step is enough to get there, and you can grow it one task at a time.</p>
`,
  },
  {
    slug: 'best-ai-business-automation-tools-2026',
    title: 'The Best AI Business Automation Tools for Solo Founders in 2026',
    excerpt: 'Copilots, orchestrators and full agent teams — a buyer guide that separates real automation from demo hype.',
    date: '2026-12-04',
    readTime: '8 min read',
    body: `
<p>The market for AI business tools is crowded, and many products look similar in a demo. For a solo founder, the important question is not which tool is the most impressive, but which kind of tool matches the work you actually need done. This guide groups the options into three categories, explains what each does well and where each falls short, and suggests who each one is for.</p>

<h2>1. Single chatbots and copilots</h2>
<h3>What they do well</h3>
<p>General-purpose chat assistants and the copilots built into office, email and coding tools are excellent at one-off, in-the-moment tasks. They draft and rewrite text, summarise documents, explain unfamiliar topics, suggest formulas and help you think through a problem. Setup is minimal: you open them and start typing. Because you drive every step, you stay in control of what happens.</p>
<h3>Where they fall short</h3>
<p>They depend on you to supply context every time and to carry results from one step to the next. Most do not keep a structured memory of your business, cannot split a large goal into parallel tasks, and do not act on a schedule. You remain the person doing the joining up.</p>
<h3>Who they are for</h3>
<p>Founders whose AI needs are mostly ad hoc: writing help, research questions and quick analysis. If that describes you, a good copilot may be the only tool you need.</p>

<h2>2. Workflow builders</h2>
<h3>What they do well</h3>
<p>Workflow automation platforms connect your apps with triggers and actions: when a form is submitted, add a row to a spreadsheet, send a notification and create a task. Many now include AI steps that can classify, summarise or draft text inside a workflow. They are reliable for processes that follow the same path every time, and they can run around the clock without you.</p>
<h3>Where they fall short</h3>
<p>Workflows are rigid by design. They are best when you can describe every step in advance, and they struggle with open-ended work such as researching a market or writing a strategy. Complex workflows can become fragile and hard to maintain, especially when one of the connected apps changes. Costs can also rise with the number of tasks or steps you run.</p>
<h3>Who they are for</h3>
<p>Founders with clearly defined, repeatable processes that move data between apps: lead capture, invoicing notifications, simple support routing and reporting.</p>

<h2>3. Agent orchestration platforms</h2>
<h3>What they do well</h3>
<p>Agent orchestration platforms run several AI agents, each with a specialist role, under a coordinating overseer. You give the system a goal, and it plans tasks, assigns them to the right agents, reviews the results and keeps a shared memory of decisions. The better platforms include approval gates for spending, contracts and customer contact, budget caps, and a log of what each agent did. This makes them suited to multi-step, cross-functional work such as market research followed by positioning, copy and a sense-check.</p>
<h3>Where they fall short</h3>
<p>They take more setup than a chatbot: you need to write clear goals and rules, decide what needs your approval and set sensible budgets. Output quality depends on the underlying models and on how well the agents are instructed, so you still need to review their work. Some developer-focused frameworks offer great flexibility but expect you to write and host code yourself.</p>
<h3>Who they are for</h3>
<p>Solo founders who are already acting as the coordinator of many recurring, multi-step jobs and want to delegate the middle of the work while keeping the final decisions.</p>

<h2>How to choose</h2>
<p>Start with your own workload rather than the feature lists. Write down the tasks that took the most time last month and sort them into three groups: one-off questions, fixed processes that move data between apps, and multi-step projects that need research, writing and judgement. The largest group points to the category that will save you the most time.</p>
<p>Whatever you choose, check a few things before you commit:</p>
<ul>
<li><strong>Control:</strong> can you require approval before anything spends money, contacts customers or is published?</li>
<li><strong>Cost visibility:</strong> can you see what each run costs and set limits you can change yourself?</li>
<li><strong>Data handling:</strong> is it clear where your data is stored and how it is used, in line with your UK GDPR obligations?</li>
<li><strong>Exit:</strong> can you export your data and outputs if you move on?</li>
</ul>
<p>Many founders end up using more than one category: a copilot for daily writing, a workflow builder for fixed app-to-app processes and an agent team for the larger projects. The aim is not the most tools, but the fewest that cover the work you actually do.</p>
`,
  },
];

export function getArticles(): Article[] {
  return ARTICLES;
}

export function getArticleBySlug(slug: string): Article | undefined {
  return ARTICLES.find(a => a.slug === slug);
}

export function articleReadMinutes(a: Article): number {
  return parseInt(a.readTime, 10) || 5;
}
