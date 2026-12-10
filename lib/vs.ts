export type VsPage = {
  slug: string;
  col: 1 | 2 | 3; // column in the homepage comparison table
  title: string;
  them: string;
  heading: string;
  intro: string;
  faq: [string, string][];
};

export const vsPages: VsPage[] = [
  {
    slug: 'chatgpt',
    col: 1,
    title: 'AI Command Hub vs ChatGPT',
    them: 'ChatGPT and other chat assistants',
    heading: 'Chat assistants answer. This gets things done.',
    intro: 'A chatbot waits for your next prompt. The Overseer keeps working through the plan, hands tasks to the right specialist and tells you what happened.',
    faq: [
      ['Is AI Command Hub just ChatGPT with extra steps?', 'No. A chat assistant replies to one prompt at a time. Here you set a goal once and an Overseer breaks it into tasks, hands them to 16 specialist agents, runs them and briefs you in plain English.'],
      ['Can I still chat with an agent directly?', 'Yes. Every agent has its own chat, and it can read what the rest of the team has posted to the shared Blackboard.'],
      ['Will it spend money or email customers on its own?', 'No. Spending, contracts, company registration, financial decisions, publishing and customer contact always wait behind a hard approval gate until you say yes.'],
      ['Do I need to write prompts or code?', 'No. Describe the business and what success looks like — “10 paying clients in 3 months” is enough.'],
    ],
  },
  {
    slug: 'zapier-make',
    col: 2,
    title: 'AI Command Hub vs Zapier and Make',
    them: 'Zapier, Make and other automation tools',
    heading: 'Automation tools need you to build every flow.',
    intro: 'Zaps and scenarios do exactly what you wire up. Here you describe the goal and the agents decide the steps, so you’re not stuck drawing diagrams.',
    faq: [
      ['Does AI Command Hub replace my automations?', 'It does a different job. Automation tools repeat fixed steps you have wired up. AI Command Hub plans and does open-ended work — research, strategy, copy, financial models — and reports back.'],
      ['Do I have to build workflows?', 'No. You give it a goal, and the Overseer decides the tasks and which specialist handles each one.'],
      ['Can I keep costs under control?', 'Yes. Set budget caps per agent, per loop and overall, tracked in pounds. When a cap is reached the agents pause and you are told.'],
      ['Can it run things on a schedule?', 'Yes. Loops run repeating review and research cycles with a stop condition, a budget cap and a full run history.'],
    ],
  },
  {
    slug: 'crewai-autogpt',
    col: 3,
    title: 'AI Command Hub vs CrewAI and AutoGPT',
    them: 'CrewAI, AutoGPT and other DIY agent frameworks',
    heading: 'Agent frameworks need a developer.',
    intro: 'Frameworks are powerful but you write the code, host it and build your own safety rails. AI Command Hub ships with the team, the memory, the gates and the budgets ready to go.',
    faq: [
      ['Who should use a framework instead?', 'If you want to build and wire your own agent framework, CrewAI and AutoGPT are the right tools. AI Command Hub is for running the business, not building agents.'],
      ['Do I need to host anything?', 'No. Sign up and your Overseer and 16 specialist agents are ready, with no code and no servers to run.'],
      ['Can I choose which AI model each agent uses?', 'Yes. Pick a model per agent, including hundreds of models through your own OpenRouter key, with automatic fallback.'],
      ['What stops the agents going too far?', 'Hard approval gates for money, contracts, publishing and customer contact, plus budget caps on every agent and loop.'],
    ],
  },
];
