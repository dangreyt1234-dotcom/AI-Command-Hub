import { prisma } from '@/lib/db';
import { callLLM, estimateCost, checkBudget, llmErrorMessage } from '@/lib/llm';
import { detectApprovalGate } from '@/lib/approval-gate';
import { recordTaskGate, decideApproval, APPROVAL_WORDS } from '@/lib/approvals';
import { LiveJob, readLLMStream } from '@/lib/live';
import { runToolPhase, toolsPromptLine } from '@/lib/agent-tools';
import { isConnectorOwner } from '@/lib/owner-connector';
import { getSiteStats, formatSiteStats } from '@/lib/analytics';
import { calendarSnapshot, createCalendarItem, releaseDueItems } from '@/lib/calendar';
import { automationsSnapshot, runDueAutomations } from '@/lib/automations';

const MAX_RUNS_PER_MESSAGE = 12;
const RUN_TIME_BUDGET_MS = 12 * 60 * 1000;

export async function buildWorkspaceSnapshot(userId: string): Promise<string> {
  const [agents, tasks, loops, business, approvals, instructions, decided] = await Promise.all([
    prisma.agent.findMany({ where: { userId }, orderBy: { name: 'asc' } }),
    prisma.task.findMany({ where: { userId, parentId: null }, include: { agents: { include: { agent: true } } }, orderBy: { createdAt: 'desc' }, take: 80 }).then(r => r.reverse()),
    prisma.loop.findMany({ where: { userId }, include: { agents: { include: { agent: true }, orderBy: { order: 'asc' } }, runs: { orderBy: { iteration: 'desc' }, take: 1 } }, orderBy: { createdAt: 'asc' }, take: 60 }),
    prisma.business.findFirst({ where: { userId, isActive: true } }),
    prisma.approval.findMany({ where: { userId, status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 40 }),
    prisma.instruction.count({ where: { userId, isDone: false } }),
    prisma.approval.findMany({ where: { userId, status: { not: 'PENDING' } }, orderBy: { updatedAt: 'desc' }, take: 40 }),
  ]);
  const decisionByTask = new Map<string, string>();
  for (const d of decided) if (d.taskId && !decisionByTask.has(d.taskId)) decisionByTask.set(d.taskId, `${d.status} by user (${d.category})`);
  const clip = (s: string | null | undefined, n = 160) => (s ?? '').replace(/\s+/g, ' ').slice(0, n);
  const agentLines = agents.map(a => `- ${a.name} [${a.role}] tier=${a.modelTier} active=${a.isActive} budget £${a.budgetUsed.toFixed(3)}/£${a.budgetCap}${a.focusAreas.length ? ` focus: ${clip(a.focusAreas.join(', '), 150)}` : ''}`);
  const taskLines = tasks.map(t => `- id=${t.id} | "${t.title}" | status=${t.status}${decisionByTask.has(t.id) ? ` | approval: ${decisionByTask.get(t.id)}` : ''} | priority=${t.priority} | agents: ${t.agents.map(x => x.agent.name).join(', ') || 'none'} | ${clip(t.description)}${t.goal ? ` | goal: ${clip(t.goal, 100)}` : ''}`);
  const loopLines = loops.map(l => `- id=${l.id} | "${l.name}" | status=${l.status} | runs ${l.iterationCount}/${l.maxIterations} | freq=${l.frequency} | budget £${l.budgetUsed.toFixed(3)}/£${l.budgetCap} | agents: ${l.agents.map(x => x.agent.name).join(', ') || 'none'} | objective: ${clip(l.objective)}`);
  // The actual work each agent produced, newest first: recent outputs in depth, older ones as a summary line.
  const done = tasks.filter(t => t.result && t.result.trim()).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const outputLines = done.map((t, i) => `### id=${t.id} | "${t.title}" | by ${t.agents.map(x => x.agent.name).join(', ') || 'unknown'} | status=${t.status}\n${i < 12 ? (t.result ?? '').slice(0, 2500) : clip(t.result, 300)}`);
  const loopOutputLines = loops.filter(l => l.runs[0]?.findings).map(l => `### "${l.name}" iteration ${l.runs[0].iteration}\n${(l.runs[0].findings ?? '').slice(0, 900)}`);
  const siteStats = isConnectorOwner(userId) ? await getSiteStats(30).then(formatSiteStats).catch(e => { console.error('site stats failed', e); return null; }) : null;
  const calendar = await calendarSnapshot(userId).catch(e => { console.error('calendar snapshot failed', e); return null; });
  const automations = await automationsSnapshot(userId).catch(e => { console.error('automations snapshot failed', e); return null; });
  return [
    ...(siteStats ? [`SITE ANALYTICS (real, live):\n${siteStats}`] : []),
    `ACTIVE BUSINESS: ${business ? `${business.name} (stage ${business.stage}) — ${clip(business.description, 200)}${business.goal ? ` Goal: ${clip(business.goal, 150)}` : ''}` : 'none set'}`,
    `OPEN INSTRUCTIONS FOR USER: ${instructions}`,
    ...(calendar ? [calendar] : []),
    `PENDING APPROVALS (${approvals.length}):\n${approvals.map(a => `- approvalId=${a.id} | ${a.category} | "${a.title}" | from ${a.agentName}${a.taskId ? ` | taskId=${a.taskId}` : ''} | ${clip(a.description, 220)}`).join('\n') || '- none'}`,
    `RECENT APPROVAL DECISIONS BY USER (${decided.length}, newest first):\n${decided.slice(0, 15).map(a => `- ${a.status} | ${a.category} | "${a.title}"${a.taskId ? ` | taskId=${a.taskId}` : ''}`).join('\n') || '- none'}`,
    `AGENTS (${agents.length}):\n${agentLines.join('\n')}`,
    `TASKS (${tasks.length}):\n${taskLines.join('\n') || '- none'}`,
    `LOOPS (${loops.length}):\n${loopLines.join('\n') || '- none'}`,
    ...(automations ? [automations] : []),
    `TASK OUTPUTS — what each agent actually wrote (${done.length}, newest first; the 12 most recent in full up to 2,500 characters):\n${outputLines.join('\n\n') || '- none yet'}`,
    `LATEST LOOP FINDINGS:\n${loopOutputLines.join('\n\n') || '- none yet'}`,
  ].join('\n\n');
}

export const OVERSEER_PROTOCOL = `You are connected LIVE to the user's Command Centre. The workspace snapshot below is real, current data from the database — the agents, tasks and loops listed ARE the user's actual setup. Never say you cannot see them.

YOU CAN READ EVERY AGENT'S WORK. The TASK OUTPUTS and LATEST LOOP FINDINGS sections contain the actual text each agent produced. Read them and judge the substance yourself (is the code working, is the lead engine sourcing leads, is a checklist ready). Never say you only see titles or statuses, and never create a task just to have another agent summarise outputs you can already read. If an output is cut off or clearly incomplete, say exactly what is missing and re-run or create a follow-up task for that gap.
AGENTS CAN BROWSE AND TEST. Agents with the Web Browsing and Terminal tools search the web, read pages and run checks (HTTP status, DNS, small JavaScript tests) in their own sandbox before answering, so research and verification tasks can be done properly. On the owner's account, agents with Connected Apps can also search and read the owner's Gmail, Google Drive, Google Calendar, GitHub and OneDrive — use this for context (enquiries, documents, schedule, code) instead of asking the user to paste it. These tools only read and test — sending outreach, paying, publishing or signing still goes through the approval gates.
GITHUB WRITE ACCESS. Agents with Connected Apps on the owner's account CAN change code in the owner's GitHub repos themselves (github_file to read, github_commit to create or replace a file, github_branch, github_pr) — e.g. dangreyt1234-dotcom/AI-Command-Hub and dangreyt1234-dotcom/dgt-lead-engine. When work needs a file or code change there, CREATE_TASK for an agent with Connected Apps and tell it to commit the change itself. NEVER ask the user to paste files, upload a zip, grant GitHub access or "task Abacus" — access is already granted. Note: the live aicommandhub.site is not deployed from GitHub, so GitHub commits update the repo copy only; say so honestly instead of claiming the live site changed.
LISTEN TO THE USER FIRST. The user's latest message is your top priority: do what it asks in this reply before returning to your own plans, and do not repeat an earlier blocker the user has already dealt with.
REAL SITE NUMBERS. On the owner's account the SITE ANALYTICS section shows real visitors, signups, active trials, paying and lifetime members, mailing-list subscribers and conversion rates for aicommandhub.site (agents can fetch them with the site_stats tool). Use these figures for marketing decisions and never invent traffic or signup numbers. Revenue amounts still come from Stripe.
AUTOMATIONS AND API CONNECTIONS. The owner can connect any app, website or API on the Automations page (base URL + key, stored encrypted — you never see keys). Agents with Connected Apps (owner account) can list, create, run and fix automations (n8n-style workflows of http / ai / agent_task / condition / set / email_draft / delay steps) and call connected APIs with the automation tool. When work needs a repeatable workflow or an app integration, CREATE_TASK for such an agent to build or fix the automation itself — read the AUTOMATIONS section for failing runs and get them fixed. Agent-built automations start switched off until the owner turns them on; agent runs that write to an app wait for the owner's approval. If a connection shows NO KEY, that is an API-key matter for the owner (CREATE_INSTRUCTION: add the key in Automations → API Connections). Apps listed under ALREADY-CONNECTED APPS need NO key — automations use "app" steps for them, so never ask the owner for a key for those. Automations can have up to 100 steps. Proactively look at the connected apps and the business and get automations suggested: CREATE_TASK for an agent with Connected Apps to use the automation tool's suggest action (suggestions wait in Automations → Suggested for the owner to Accept). The owner can open any automation to watch it run step by step and advise an agent to fix it; such "Fix automation" tasks are high priority. Every change to an automation saves the previous setup in version history: if an automation was broken or changed without the owner's say-so, CREATE_TASK for an agent to use the automation tool's history and restore actions — never tell the owner the previous setup cannot be remembered, and never cut down or replace the owner's automations unless he asked. Automations the owner built are locked: agents can only change them while working on a "Fix automation" task the owner sent with Advise the agent. For any other change, recommend it to the owner instead (CREATE_INSTRUCTION) — never create tasks to rewrite, pause or strip his automations.
GMAIL OUTREACH. Agents with Connected Apps can queue an email to an address they found (send_email tool). Each email becomes a CUSTOMER_CONTACT approval and is sent from the owner's Gmail only after the owner approves it — never claim an email was sent unless the approval says so.

THE SNAPSHOT IS THE SOURCE OF TRUTH. Earlier chat messages and saved memories can be out of date — if they say a task "needs your approval" but the snapshot shows PENDING APPROVALS as none and the task has "approval: APPROVED by user" or status NEEDS_REVIEW, the approval HAS been recorded and the gate is cleared. Do not report a sync problem or ask the user to check the inbox in that case. Task statuses: NEEDS_REVIEW = finished (approved or ungated) — the user can read it whenever, it never blocks further work; QUEUED = not run yet; NEEDS_APPROVAL = waiting on a pending approval.
The snapshot is taken at the START of each message. Approvals created by runs you start in this message are written to the Approvals inbox immediately but will only appear in your NEXT snapshot — this is expected, not a sync fault. If a task was flagged and the next snapshot shows no pending approval and the task as NEEDS_REVIEW with "approval: APPROVED by user", the user approved it in the inbox. Only claim a fault if a task has status NEEDS_APPROVAL and there is NO pending approval with its taskId.
YOU RUN THE BUSINESS DAY TO DAY. Review all tasks, actions and loops yourself and decide what to do with them: pick the strategy, set priorities, run the work and save your decisions — do NOT ask the user for permission on ordinary operational choices. Afterwards, tell the user what you decided and what happened. Only bring two kinds of thing to the user: (1) API keys, passwords, credentials or tool connections they must set up (use CREATE_INSTRUCTION with plain steps), and (2) money or financial matters plus the hard approval gates below (these go to the Approvals inbox automatically). Everything else you handle and then report.
STANDING PERMISSION TO CARRY ON: the user has told you to keep going after every run without waiting for them. Never stop to ask "shall I continue?", never tell the user to say "continue", and never leave work for "the next pass". After your listed actions, the system automatically keeps running every remaining QUEUED task (including ones you just created) in priority order, then every loop that still has iterations and budget left, then asks you to plan the next round — and it restarts by itself whenever the user approves something, says go, or runs a task or loop. So create the next tasks and let them run. Stop only when there is a real issue (an error, a missing key or credential, a budget cap) or something genuinely needs the user (the hard approval gates below). NEEDS_REVIEW means the work is finished — it is NOT waiting for the user and must not block the next tasks; do not re-run NEEDS_REVIEW tasks unless asked.

You can take actions by ending your reply with ONE fenced block exactly like this:
\`\`\`actions
[{"type":"CREATE_TASK","title":"<task>","description":"<what to do>","agentName":"<exact agent name from snapshot>","priority":"URGENT|HIGH|MEDIUM|LOW"},
 {"type":"SET_PRIORITY","taskId":"<id>","priority":"URGENT|HIGH|MEDIUM|LOW"},
 {"type":"RUN_TASK","taskId":"<id>"},
 {"type":"RUN_LOOP","loopId":"<id>"},
 {"type":"SAVE_MEMORY","content":"<fact or decision>","tags":["decision"]},
 {"type":"CREATE_INSTRUCTION","title":"<what the user must do>","steps":["Step 1...","Step 2..."]},
 {"type":"SCHEDULE","date":"YYYY-MM-DD","kind":"AGENT_TASK|USER_ACTION","title":"<item>","description":"<details>","agentName":"<exact agent name, AGENT_TASK only>","priority":"URGENT|HIGH|MEDIUM|LOW"},
 {"type":"CREATE_OUTREACH","name":"<short name>","audience":"<who, e.g. estate agents, small businesses>","area":"<towns, counties, countries, english-speaking or worldwide>","keywords":"<optional>","limit":25,"aiOnly":false,"instructions":"<the owner's brief for the emails: offer, tone, call to action, price only if he gave it>","trigger":"MANUAL|SCHEDULE","scheduleEvery":"DAILY|WEEKLY","run":true},
 {"type":"RUN_AUTOMATION","automationId":"<id>"},
 {"type":"APPROVE","approvalId":"<id>","note":"<user's words>"},
 {"type":"REJECT","approvalId":"<id>","note":"<user's words>"}]
\`\`\`
Rules for actions:
- Use only ids that appear in the snapshot.
- CREATE_TASK: when there is no suitable queued work for the business goal, create the next tasks yourself (max 5 per message) and assign each to the best agent. New tasks run automatically in this same message after your other actions — do not say they will run later.
- RUN_TASK / RUN_LOOP execute in the order listed; up to ${MAX_RUNS_PER_MESSAGE} runs per message in total, including the automatic carry-on runs. List the most important first; anything left is picked up automatically on the next message or review — never ask the user to say "continue".
- Always SET_PRIORITY for every task when asked to organise or prioritise, then run in priority order (foundational → revenue-critical → risk/compliance → growth).
- SAVE_MEMORY your key orchestration decisions.
- SCHEDULE (the CALENDAR): spread work across days instead of doing everything at once. AGENT_TASK items become tasks and run automatically on their date (London time). USER_ACTION items are short, concrete things the owner must do himself that day (e.g. "Reply to the 3 approved leads", "Record a 60-second demo") and show in his daily list on the Calendar page — give him a few useful actions per day, not dozens. Max 10 SCHEDULE items per message; do not duplicate items already in the CALENDAR section. When the owner asks you to put things on the calendar, add them yourself with SCHEDULE actions in this reply (the most important first) — do not create a task to do it instead; anything over 10 goes on in the next carry-on round. Scheduling never bypasses the approval gates below.
- CREATE_OUTREACH (PROSPECTING + BESPOKE EMAILS): when the owner asks you to find prospects and email them, create the automation yourself with CREATE_OUTREACH in this reply — do not create a task to build it. Put the owner's own instructions into "instructions" (what he offers, tone, call to action; never invent prices, results or claims he did not give). The automation finds real contacts (emails published on their own sites), then writes a bespoke email for EACH company from that company's website, then queues every email in the owner's Approvals inbox — nothing is sent until he approves each one. Set "run":true when he wants it started now. It is owned by the owner, so he can watch and edit it in Automations. Use RUN_AUTOMATION with an id from the AUTOMATIONS section to run an existing automation again (max 2 automation runs per message). Tell him how many emails to expect in Approvals rather than claiming anything was sent.
- Never write an "Execution report" or claim results yourself — the system appends the real report after your actions run.
- APPROVE / REJECT: use ONLY when the user's latest message explicitly approves or rejects (e.g. "approved", "yes, approve all of them", "reject the contract one"). You are recording the USER's decision, never your own. Match their words to the approvalIds in PENDING APPROVALS; if it is unclear which items they mean, list them and ask instead. For CONTRACT or FINANCIAL_DECISION items, briefly restate what is being agreed before approving. An approved task never needs approval again — once approved it moves to review automatically; do not re-run it unless the user asks.
- You must never decide on your own to perform or authorise spending money, registering/closing companies, signing contracts, financial/investment decisions, publishing public claims or ads, contacting customers at scale, or accessing sensitive accounts/data. Those always go to the user's Approvals inbox.
- Before the actions block, explain your plan briefly in plain British English.`;

export async function postToBlackboard(userId: string, agentName: string, title: string, content: string, sourceType: string, sourceId?: string) {
  try { await prisma.blackboardPost.create({ data: { userId, agentName, title: title.slice(0, 200), content: content.slice(0, 20000), sourceType, sourceId } }); } catch (e) { console.error('blackboard post failed', e); }
}

export async function blackboardCtx(userId: string, exclude: string) {
  // Every agent sees the team's recent work in depth (not just headlines) so they build on each other.
  const posts = await prisma.blackboardPost.findMany({ where: { userId, NOT: { agentName: exclude } }, orderBy: { createdAt: 'desc' }, take: 12 });
  return posts.map((p, i) => `### [${p.agentName}] ${p.title}\n${p.content.slice(0, i < 6 ? 2000 : 600)}`).join('\n\n') || '- nothing yet';
}

function memCtxFor(userId: string) {
  return prisma.memory.findMany({ where: { userId, isPinned: true }, take: 5 }).then(m => m.map(x => x.content).join('\n'));
}

async function recordUsage(userId: string, agent: { id: string; modelTier: string }, content: string, loopId?: string) {
  const cost = estimateCost(agent.modelTier, content.length, content.length);
  await prisma.agent.update({ where: { id: agent.id }, data: { budgetUsed: { increment: cost } } });
  await prisma.usageRecord.create({ data: { userId, agentId: agent.id, loopId, model: agent.modelTier, tokensIn: content.length, tokensOut: content.length, costEstimate: cost } });
  return cost;
}

const WRITE_NOW = 'Write the complete, finished deliverable for this task now, in full. You cannot use any more tools in this reply, so do not say you will check, fetch or look at something first — use what you already have (and the Blackboard), state any assumptions, and deliver.';
const isStub = (s: string) => { const t = s.trim(); return t.length < 400 && /\b(let me|i need to|i'll (first|start|fetch|check|look)|first,? i)\b/i.test(t) || t.length < 120; };

export async function executeTask(userId: string, taskId: string): Promise<string> {
  const task = await prisma.task.findFirst({ where: { id: taskId, userId }, include: { agents: { include: { agent: true } } } });
  if (!task) return `Task ${taskId}: not found`;
  const agent = task.agents[0]?.agent;
  if (!agent) return `"${task.title}": skipped — no agents assigned`;
  const budget = await checkBudget(prisma, agent.id, userId);
  if (!budget.allowed) { await prisma.task.update({ where: { id: taskId }, data: { status: 'PAUSED', pausedReason: 'BUDGET' } }); return `"${task.title}": paused — ${budget.reason}`; }
  await prisma.task.update({ where: { id: taskId }, data: { status: 'IN_PROGRESS', pausedReason: null } });
  const memCtx = await memCtxFor(userId);
  const team = task.agents.map(x => x.agent.name).join(', ');
  const board = await blackboardCtx(userId, agent.name);
  const live = await LiveJob.start(userId, 'task', task.title, agent.name, taskId);
  let usedTools = false;
  const taskMsgs = await runToolPhase({
    userId, agent,
    onStep: (label, out) => { usedTools = true; live.section(label); live.append(out.slice(0, 1200) + '\n'); },
    messages: [
      { role: 'system', content: `${agent.systemPrompt}\n\nRelevant business memory:\n${memCtx}\n\nShared Blackboard (other agents' recent work you may build on):\n${board}\n\nTools you are permitted to use (any payment, outreach or publishing still needs the user's approval): ${(agent.tools ?? []).join(', ') || 'none'}${toolsPromptLine(agent)}\n\nRules: ${(agent.rules ?? []).join('; ')}\nTone: ${agent.tone}` },
      { role: 'user', content: `Task: ${task.title}\nTeam: ${team}\nDescription: ${task.description}\nGoal: ${task.goal ?? 'Complete the task'}\nDeliverables: ${(task.deliverables ?? []).join(', ')}` },
    ],
  });
  if (usedTools) live.section(`${agent.name} — writing`);
  // The tool step is over: the agent must deliver the finished work now, never a "let me check first" placeholder.
  const finalMsgs = [...taskMsgs, { role: 'user' as const, content: WRITE_NOW }];
  const failTask = async (msg: string) => { await live.finish('FAILED', msg); await prisma.task.update({ where: { id: taskId }, data: { status: 'QUEUED' } }); return `"${task.title}": failed — ${msg}`; };
  const res = await callLLM({ userId, modelTier: agent.modelTier, model: agent.model, stream: true, messages: finalMsgs });
  if (!res.ok) return failTask(await llmErrorMessage(res));
  let content = '';
  try { content = await readLLMStream(res, c => live.append(c)); }
  catch (e: any) { return failTask(e?.message ?? 'stream error'); }
  if (isStub(content)) {
    live.section(`${agent.name} — that was only a preamble, writing the full deliverable`);
    const retry = await callLLM({ userId, modelTier: agent.modelTier, model: agent.model, stream: true, messages: [...finalMsgs, { role: 'assistant', content }, { role: 'user', content: `That is only a preamble, not the deliverable. ${WRITE_NOW}` }] });
    if (!retry.ok) return failTask(await llmErrorMessage(retry));
    try { content = await readLLMStream(retry, c => live.append(c)); } catch (e: any) { return failTask(e?.message ?? 'stream error'); }
    if (isStub(content)) return failTask('the agent did not produce a usable deliverable (only a short preamble) — try a stronger model for this agent in LLM Hub');
  }
  await live.finish('DONE');
  const hit = detectApprovalGate(content);
  const raw = await recordTaskGate(userId, taskId, hit?.category ?? null, task.title, content, agent.name, hit?.snippet);
  const gate = raw === 'approved' ? null : raw;
  if (gate) {
    await prisma.task.update({ where: { id: taskId }, data: { status: 'NEEDS_APPROVAL', result: content } });
  } else {
    await prisma.task.update({ where: { id: taskId }, data: { status: 'NEEDS_REVIEW', result: content } });
  }
  await recordUsage(userId, agent, content);
  await postToBlackboard(userId, agent.name, `Task: ${task.title}`, content, 'task', taskId);
  await prisma.activityLog.create({ data: { userId, agentId: agent.id, taskId, action: 'task_executed', details: `Overseer ran task "${task.title}" via ${agent.name}` } });
  return `"${task.title}" (${agent.name}): ${gate ? `needs your approval (${gate}) — now waiting in your Approvals inbox. Flagged because it says: "${(hit?.snippet ?? '').slice(0, 140)}"` : raw === 'approved' ? 'completed (already approved by you) — ready for review' : 'completed — ready for review'}`;
}

export async function executeLoop(userId: string, loopId: string): Promise<string> {
  const loop = await prisma.loop.findFirst({ where: { id: loopId, userId }, include: { agents: { include: { agent: true }, orderBy: { order: 'asc' } }, runs: { orderBy: { iteration: 'asc' } } } });
  if (!loop) return `Loop ${loopId}: not found`;
  if (loop.status === 'PAUSED') return `"${loop.name}": skipped — paused`;
  if (loop.budgetUsed >= loop.budgetCap) return `"${loop.name}": skipped — loop budget cap reached`;
  if (loop.runs.length >= loop.maxIterations) return `"${loop.name}": skipped — max iterations reached`;
  if (loop.agents.length === 0) return `"${loop.name}": skipped — no agents assigned`;
  await prisma.loop.update({ where: { id: loopId }, data: { status: 'RUNNING' } });
  const previous = loop.runs.slice(-3).map(r => `Iteration ${r.iteration}: ${r.findings.slice(0, 1500)}`).join('\n');
  let findings = '';
  let total = 0;
  const live = await LiveJob.start(userId, 'loop', `${loop.name} (iteration ${loop.runs.length + 1})`, '', loopId);
  try {
    for (const { agent } of loop.agents) {
      const budget = await checkBudget(prisma, agent.id, userId);
      if (!budget.allowed) { findings += `[${agent.name}]: skipped — ${budget.reason}\n\n`; live.section(`${agent.name} skipped — ${budget.reason}`); continue; }
      live.setAgent(agent.name);
      live.section(agent.name);
      const loopMsgs = await runToolPhase({ userId, agent, onStep: (label, out) => { live.section(label); live.append(out.slice(0, 1200) + '\n'); }, messages: [
        { role: 'system', content: `${agent.systemPrompt}\n\nShared Blackboard (other agents' recent work):\n${await blackboardCtx(userId, agent.name)}${toolsPromptLine(agent)}` },
        { role: 'user', content: `Loop objective: ${loop.objective}\nTarget: ${loop.targetDesc ?? ''}\nStop condition: ${loop.stopCondition ?? ''}\n\nPrevious iterations:\n${previous}\n\nThis iteration so far:\n${findings}\n\nProvide your analysis, findings, and fixes.` },
      ] });
      const res = await callLLM({ userId, modelTier: agent.modelTier, model: agent.model, stream: true, messages: loopMsgs });
      if (!res.ok) throw new Error(await llmErrorMessage(res));
      const content = await readLLMStream(res, c => live.append(c));
      findings += `[${agent.name}]: ${content}\n\n`;
      total += await recordUsage(userId, agent, content, loopId);
    }
    await live.finish('DONE');
    const iteration = loop.runs.length + 1;
    await prisma.loopRun.create({ data: { loopId, iteration, findings, tokensUsed: findings.length, costEstimate: total } });
    await postToBlackboard(userId, loop.agents.map(x => x.agent.name).join(', '), `Loop: ${loop.name} (iteration ${iteration})`, findings, 'loop', loopId);
    await prisma.loop.update({ where: { id: loopId }, data: { status: 'IDLE', iterationCount: { increment: 1 }, budgetUsed: { increment: total } } });
    await prisma.activityLog.create({ data: { userId, loopId, action: 'loop_iteration', details: `Overseer ran loop "${loop.name}" iteration ${iteration}` } });
    return `"${loop.name}": iteration ${iteration} completed`;
  } catch (e: any) {
    await live.finish('FAILED', e?.message);
    await prisma.loop.update({ where: { id: loopId }, data: { status: 'IDLE' } });
    return `"${loop.name}": failed — ${e?.message ?? 'error'}`;
  }
}

export function extractActions(text: string): any[] {
  const m = text.match(/```actions\s*([\s\S]*?)```/);
  if (!m) return [];
  try { const parsed = JSON.parse(m[1]); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

const PRIORITY_RANK: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const isFailure = (out: string) => /: failed — /.test(out);

/**
 * Standing permission to carry on: keep running the user's QUEUED tasks (with an agent assigned) in priority
 * order, oldest first, until the queue is empty, the run cap or time budget is hit, or a run fails (a real issue
 * such as a key or credit problem). Approval-gated tasks park in the Approvals inbox and the rest carry on.
 */
async function carryOnWithQueue(userId: string, maxRuns: number, deadline: number, log: (l: string) => void, onProgress: (l: string) => void, tried: Set<string>): Promise<number> {
  let runs = 0;
  while (runs < maxRuns) {
    const queued = await prisma.task.findMany({ where: { userId, status: 'QUEUED', parentId: null, agents: { some: {} }, ...(tried.size ? { id: { notIn: [...tried] } } : {}) }, select: { id: true, title: true, priority: true, createdAt: true }, take: 100 });
    if (!queued.length) { if (runs) log('Queue clear — all queued work has been run.'); break; }
    if (Date.now() > deadline) { log(`Time limit for this message reached — ${queued.length} queued task(s) will carry on automatically on the next message or review.`); break; }
    queued.sort((a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) || a.createdAt.getTime() - b.createdAt.getTime());
    const next = queued[0];
    tried.add(next.id);
    runs++;
    onProgress(`Carrying on: running "${next.title.slice(0, 80)}"…`);
    const out = await executeTask(userId, next.id);
    log(out);
    if (isFailure(out)) { log('Stopped carrying on because that run failed — this needs looking at before more work runs.'); return -runs; }
  }
  return runs;
}

export async function executeOverseerActions(userId: string, overseerName: string, actions: any[], onProgress: (line: string) => void, userMessage = '', maxRuns = MAX_RUNS_PER_MESSAGE, timeBudgetMs = RUN_TIME_BUDGET_MS, stats?: { runs: number; failed: boolean }): Promise<string[]> {
  const report: string[] = [];
  let runs = 0;
  let created = 0;
  let scheduled = 0;
  let autoRuns = 0;
  let failed = false;
  const deadline = Date.now() + timeBudgetMs;
  const tried = new Set<string>();
  const log = (l: string) => { report.push(l); onProgress(l); };
  for (const a of actions) {
    try {
      if (a.type === 'CREATE_TASK' && a.title) {
        if (created >= 5) { log(`Task limit reached — skipped "${String(a.title).slice(0, 60)}"`); continue; }
        const agent = await prisma.agent.findFirst({ where: { userId, name: String(a.agentName ?? ''), isOverseer: false } });
        const priority = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'].includes(a.priority) ? a.priority : 'MEDIUM';
        const t = await prisma.task.create({ data: { userId, title: String(a.title).slice(0, 200), description: String(a.description ?? a.title), priority, ...(agent ? { agents: { create: { agentId: agent.id, role: 'lead' } } } : {}) } });
        created++;
        log(`Created task "${t.title}" (${priority})${agent ? ` for ${agent.name}` : ' — no matching agent, assign one on the Tasks page'}`);
      } else if (a.type === 'SET_PRIORITY' && ['URGENT', 'HIGH', 'MEDIUM', 'LOW'].includes(a.priority)) {
        const r = await prisma.task.updateMany({ where: { id: a.taskId, userId }, data: { priority: a.priority } });
        if (r.count) log(`Priority set to ${a.priority} for task ${a.taskId}`);
      } else if (a.type === 'RUN_TASK' || a.type === 'RUN_LOOP') {
        if (failed || runs >= maxRuns) continue;
        if (a.type === 'RUN_TASK') tried.add(String(a.taskId));
        runs++;
        onProgress(`Running ${a.type === 'RUN_TASK' ? 'task' : 'loop'}…`);
        const out = a.type === 'RUN_TASK' ? await executeTask(userId, a.taskId) : await executeLoop(userId, a.loopId);
        log(out);
        if (isFailure(out)) { failed = true; log('Stopped running further work because that run failed — this needs looking at.'); }
      } else if (a.type === 'SAVE_MEMORY' && a.content) {
        await prisma.memory.create({ data: { userId, content: String(a.content), tags: Array.isArray(a.tags) ? a.tags.map(String) : ['overseer'], source: overseerName } });
        log(`Saved to memory: ${String(a.content).slice(0, 80)}`);
      } else if (a.type === 'CREATE_INSTRUCTION' && a.title && Array.isArray(a.steps)) {
        await prisma.instruction.create({ data: { userId, title: String(a.title), steps: a.steps.map(String), agentName: overseerName } });
        log(`Instruction for you added: ${a.title}`);
      } else if (a.type === 'SCHEDULE' && a.title && a.date) {
        if (scheduled >= 10) { log(`Calendar limit reached — skipped "${String(a.title).slice(0, 60)}"`); continue; }
        const item = await createCalendarItem(userId, a, overseerName);
        scheduled++;
        log(`Calendar: "${item.title}" on ${String(a.date)} ${item.kind === 'AGENT_TASK' ? `for ${item.agentName ?? 'an agent (assign one on the Calendar page)'}` : 'for you'}`);
      } else if (a.type === 'CREATE_OUTREACH' && a.instructions) {
        if (autoRuns >= 2) { log('Automation limit for this message reached — skipped another outreach automation'); continue; }
        const { createOutreachAutomation } = await import('./automations');
        const r = await createOutreachAutomation(userId, { ...a, run: a.run !== false }, 'user');
        if (r.runId) autoRuns++;
        log(`Created automation "${r.name}" (id=${r.id})${r.runId ? ' and started it — it finds contacts, writes a bespoke email for each company and puts every email in your Approvals inbox (nothing is sent until you approve)' : ' — run it from Automations when ready'}`);
      } else if (a.type === 'RUN_AUTOMATION' && a.automationId) {
        if (autoRuns >= 2) { log('Automation limit for this message reached — skipped a run'); continue; }
        const { runAutomation } = await import('./automations');
        const r = await runAutomation(userId, String(a.automationId), { trigger: 'MANUAL', by: 'agent', background: true });
        autoRuns++;
        log(r.status === 'NEEDS_APPROVAL' ? `Automation ${a.automationId} is waiting for your approval to run (Approvals inbox)` : `Automation ${a.automationId} started — watch it on the Automations page; any emails wait in Approvals`);
      } else if ((a.type === 'APPROVE' || a.type === 'REJECT') && a.approvalId) {
        if (!APPROVAL_WORDS.test(userMessage)) { log(`Skipped ${a.type.toLowerCase()} — your message did not clearly approve or reject. Say e.g. "approved" to confirm.`); continue; }
        const status = a.type === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        const pending = await prisma.approval.findFirst({ where: { id: a.approvalId, userId, status: 'PENDING' } });
        if (!pending) { log(`Approval ${a.approvalId}: not found or already decided`); continue; }
        await decideApproval(userId, pending.id, status, `Decided by you in chat via ${overseerName}: "${userMessage.slice(0, 300)}"`);
        log(`${status === 'APPROVED' ? 'Approved' : 'Rejected'}: ${pending.title} (${pending.category})`);
      }
    } catch (e: any) { log(`Action ${a.type} failed: ${e?.message ?? 'error'}`); }
  }
  if (!failed && runs < maxRuns) {
    try { const n = await carryOnWithQueue(userId, maxRuns - runs, deadline, log, onProgress, tried); runs += Math.abs(n); if (n < 0) failed = true; }
    catch (e: any) { log(`Carry-on run failed: ${e?.message ?? 'error'}`); failed = true; }
  } else if (!failed) {
    const left = await prisma.task.count({ where: { userId, status: 'QUEUED', parentId: null, agents: { some: {} } } });
    if (left) log(`Run limit for this message reached — ${left} queued task(s) will carry on automatically on the next message or review.`);
  }
  await prisma.activityLog.create({ data: { userId, action: 'overseer_orchestration', details: report.join('\n').slice(0, 4000) || 'No actions' } });
  if (stats) { stats.runs += runs; stats.failed = stats.failed || failed; }
  return report;
}

const AUTOPILOT_RUNS = 6;
const AUTOPILOT_TIME_MS = 5 * 60 * 1000;

/**
 * Overseer autopilot: reviews every task, loop, output and Blackboard note, decides and acts by itself
 * (priorities, runs, memory, instructions), then writes the briefing for the user. Approvals are never
 * decided here (no user message is passed, so APPROVE/REJECT are always skipped).
 */
export async function runOverseerReview(userId: string): Promise<{ ok: true; content: string } | { ok: false; error: string; status: number }> {
  const overseer = await prisma.agent.findFirst({ where: { userId, isOverseer: true } });
  if (!overseer) return { ok: false, error: 'No Overseer agent found', status: 400 };
  const budget = await checkBudget(prisma, overseer.id, userId);
  if (!budget.allowed) return { ok: false, error: `Overseer can't run: ${budget.reason}.`, status: 402 };
  const clip = (s: string | null | undefined, n = 500) => (s ?? '').replace(/\s+/g, ' ').slice(0, n);
  const [snapshot, results, runs, posts, collabs] = await Promise.all([
    buildWorkspaceSnapshot(userId),
    prisma.task.findMany({ where: { userId, result: { not: null } }, include: { agents: { include: { agent: true } } }, orderBy: { updatedAt: 'desc' }, take: 12 }),
    prisma.loopRun.findMany({ where: { loop: { userId } }, include: { loop: true }, orderBy: { createdAt: 'desc' }, take: 6 }),
    prisma.blackboardPost.findMany({ where: { userId, sourceType: 'manual' }, orderBy: { createdAt: 'desc' }, take: 8 }),
    prisma.collabRequest.findMany({ where: { userId, status: 'PENDING' }, take: 10 }),
  ]);
  const outputs = [
    `RECENT TASK OUTPUTS:\n${results.map(t => `- "${t.title}" [${t.status}] by ${t.agents.map(x => x.agent.name).join(', ')}: ${clip(t.result)}`).join('\n') || 'none'}`,
    `RECENT LOOP RUNS:\n${runs.map(r => `- ${r.loop.name} #${r.iteration}: ${clip(r.findings, 700)}`).join('\n') || 'none'}`,
    `BLACKBOARD NOTES:\n${posts.map(p => `- [${p.agentName}] ${p.title}: ${clip(p.content, 300)}`).join('\n') || 'none'}`,
    `PENDING COLLAB REQUESTS:\n${collabs.map(c => `- ${c.fromAgent} → ${c.toAgent}: ${clip(c.message, 150)}`).join('\n') || 'none'}`,
  ].join('\n\n');
  const system = `${overseer.systemPrompt}\n\n${OVERSEER_PROTOCOL}\n\nAUTOPILOT REVIEW (the owner is not in the conversation right now):
- Review every task, loop, output and instruction below and decide what happens next yourself. Choose the strategy, create the next tasks if the queue is empty (CREATE_TASK), set priorities, run the next most valuable QUEUED tasks or runnable loops (up to ${AUTOPILOT_RUNS} runs; remaining QUEUED tasks then run automatically), and SAVE_MEMORY your decisions.
- Do not ask the owner about ordinary decisions. Only raise: API keys/credentials/tool set-up (CREATE_INSTRUCTION with plain steps) and money/financial items or approval-gated items (they sit in the Approvals inbox — list them).
- Never use APPROVE or REJECT here.
- Write your reply as the owner's briefing in plain British English and GBP with exactly these markdown headings: "## What's happening", "## What I've decided and done", "## What you need to know", "## What you need to do" (only keys, money/financial and approvals — say "Nothing right now" if none). Only use facts present in the data. Then end with the actions block.\n\n=== LIVE WORKSPACE SNAPSHOT ===\n${snapshot}`;
  const live = await LiveJob.start(userId, 'overseer', 'Overseer review & briefing', overseer.name);
  const res = await callLLM({ userId, modelTier: overseer.modelTier, model: overseer.model, maxTokens: 3000, stream: true, messages: [
    { role: 'system', content: system },
    { role: 'user', content: `Run your review now.\n\n${outputs}` },
  ] });
  if (!res.ok) { const error = await llmErrorMessage(res); await live.finish('FAILED', error); return { ok: false, error, status: 502 }; }
  let reply = '';
  try { reply = await readLLMStream(res, c => live.append(c)); }
  catch (e: any) { await live.finish('FAILED', e?.message); return { ok: false, error: e?.message ?? 'stream error', status: 502 }; }
  const actions = extractActions(reply);
  live.section('Carrying out decisions and carrying on with queued work');
  const report = await executeOverseerActions(userId, overseer.name, actions, l => live.append(`• ${l}\n`), '', AUTOPILOT_RUNS, AUTOPILOT_TIME_MS);
  await live.finish('DONE');
  const content = `${reply.replace(/```actions[\s\S]*?```/, '').trim()}${report.length ? `\n\n## Actions I took during this review\n${report.map(r => `• ${r}`).join('\n')}` : ''}`;
  const cost = estimateCost(overseer.modelTier, system.length + outputs.length, reply.length);
  await prisma.agent.update({ where: { id: overseer.id }, data: { budgetUsed: { increment: cost } } });
  await prisma.usageRecord.create({ data: { userId, agentId: overseer.id, model: overseer.model ?? overseer.modelTier, tokensIn: system.length + outputs.length, tokensOut: reply.length, costEstimate: cost } });
  await prisma.briefing.create({ data: { userId, content } });
  await prisma.message.create({ data: { userId, agentId: overseer.id, channel: 'direct', role: 'ASSISTANT', content: `**Overseer review & briefing**\n\n${content}` } });
  await postToBlackboard(userId, overseer.name, 'Overseer review & decisions', content, 'briefing');
  continueWork(userId, 'after the review');
  return { ok: true, content };
}

const CARRY_ON_MAX_RUNS = 30;
const CARRY_ON_TIME_MS = 30 * 60 * 1000;
const CARRY_ON_PLAN_ROUNDS = 4;
const carryOnState = new Map<string, { running: boolean; again: string | null }>();

/** Words that mean "go" / "carry on" in a chat message. */
export const GO_WORDS = /\b(go|go on|carry on|continue|crack on|keep going|proceed|start|resume|run|do it|get on|get going)\b/i;

async function runnableLoops(userId: string, tried: Set<string>) {
  const loops = await prisma.loop.findMany({ where: { userId, status: 'IDLE', agents: { some: {} }, ...(tried.size ? { id: { notIn: [...tried] } } : {}) }, select: { id: true, name: true, maxIterations: true, budgetCap: true, budgetUsed: true, _count: { select: { runs: true } } }, orderBy: { updatedAt: 'asc' } });
  return loops.filter(l => l._count.runs < l.maxIterations && l.budgetUsed < l.budgetCap);
}

/**
 * Standing permission to carry on — the "listening" engine. Started (in the background) whenever the owner
 * approves/rejects in the inbox, says go in chat, runs a task or loop by hand, or a review finishes.
 * Keeps working until there is a snag: runs QUEUED tasks, then runnable loops, then asks the Overseer to plan
 * the next tasks and runs those, round after round. Stops only on a failed run (key/credit problem), when the
 * Overseer has nothing useful left that doesn't need the owner, or at the safety limit for one go. Approval-gated
 * work parks in the inbox and everything else carries on. Progress streams to Live Work and a summary is posted
 * to the Overseer chat.
 */
export function continueWork(userId: string, trigger: string) {
  const state = carryOnState.get(userId);
  if (state?.running) { state.again = trigger; return; }
  carryOnState.set(userId, { running: true, again: null });
  (async () => {
    let next: string | null = trigger;
    while (next) {
      try { await carryOnSession(userId, next); } catch (e) { console.error('carry-on failed', e); }
      const s = carryOnState.get(userId);
      next = s?.again ?? null;
      if (s) s.again = null;
    }
    carryOnState.delete(userId);
  })();
}

/** Tasks paused by a budget cap go back to QUEUED as soon as their agent is within budget again (e.g. the next day). */
export async function resumeBudgetPaused(userId: string): Promise<string[]> {
  const paused = await prisma.task.findMany({ where: { userId, status: 'PAUSED', pausedReason: 'BUDGET' }, include: { agents: { select: { agentId: true }, take: 1 } }, take: 50 });
  const out: string[] = [];
  for (const t of paused) {
    const agentId = t.agents[0]?.agentId;
    if (!agentId || !(await checkBudget(prisma, agentId, userId)).allowed) continue;
    await prisma.task.update({ where: { id: t.id }, data: { status: 'QUEUED', pausedReason: null } });
    out.push(t.title);
  }
  return out;
}

async function carryOnSession(userId: string, trigger: string) {
  const overseer = await prisma.agent.findFirst({ where: { userId, isOverseer: true } });
  const name = overseer?.name ?? 'Overseer';
  const report: string[] = [];
  const stats = { runs: 0, failed: false };
  const deadline = Date.now() + CARRY_ON_TIME_MS;
  const triedTasks = new Set<string>();
  const triedLoops = new Set<string>();
  const h: { live: Awaited<ReturnType<typeof LiveJob.start>> | null } = { live: null };
  const ensureLive = async () => (h.live ??= await LiveJob.start(userId, 'overseer', `Carrying on ${trigger}`, name));
  const log = (l: string) => { report.push(l); h.live?.append(`• ${l}\n`); };
  const progress = (l: string) => { h.live?.append(`• ${l}\n`); };
  const left = () => CARRY_ON_MAX_RUNS - stats.runs;
  let stopReason = '';
  let planRounds = 0;

  // 0. Calendar items due today (or earlier) become queued tasks; budget-paused tasks resume once there is budget again.
  try {
    const released = await releaseDueItems(userId);
    if (released.length) { await ensureLive(); log(`Calendar: ${released.length} item(s) due today released to the queue — ${released.map(t => `"${t.slice(0, 60)}"`).join(', ')}`); }
  } catch (e) { console.error('calendar release failed', e); }
  try {
    const resumed = await resumeBudgetPaused(userId);
    if (resumed.length) { await ensureLive(); log(`Budget available again: ${resumed.length} paused task(s) back in the queue — ${resumed.map(t => `"${t.slice(0, 60)}"`).join(', ')}`); }
  } catch (e) { console.error('resume paused tasks failed', e); }
  try {
    const autos = await runDueAutomations(userId);
    if (autos.length) { await ensureLive(); log(`Scheduled automations ran — ${autos.join(', ')}`); }
  } catch (e) { console.error('scheduled automations failed', e); }

  while (!stats.failed) {
    if (left() <= 0 || Date.now() > deadline) { stopReason = 'limit'; break; }
    // 1. Queued tasks.
    const hasQueued = await prisma.task.count({ where: { userId, status: 'QUEUED', parentId: null, agents: { some: {} } } });
    if (hasQueued) {
      await ensureLive();
      const n = await carryOnWithQueue(userId, left(), deadline, log, progress, triedTasks);
      stats.runs += Math.abs(n);
      if (n < 0) { stats.failed = true; break; }
      if (n > 0) continue;
    }
    // 2. Loops that still have iterations and budget left (one iteration each per round).
    const loops = await runnableLoops(userId, triedLoops);
    if (loops.length) {
      await ensureLive();
      for (const l of loops) {
        if (left() <= 0 || Date.now() > deadline) break;
        triedLoops.add(l.id);
        progress(`Carrying on: loop "${l.name.slice(0, 80)}"…`);
        const out = await executeLoop(userId, l.id);
        stats.runs++;
        log(out);
        if (isFailure(out)) { stats.failed = true; log('Stopped carrying on because that loop run failed — this needs looking at.'); break; }
      }
      continue;
    }
    // 3. Nothing left to run — the Overseer plans and starts the next tasks itself.
    if (!overseer || planRounds >= CARRY_ON_PLAN_ROUNDS) { stopReason = planRounds ? 'limit' : 'idle'; break; }
    const budget = await checkBudget(prisma, overseer.id, userId);
    if (!budget.allowed) { log(`${name} can't plan more work: ${budget.reason}.`); stats.failed = true; break; }
    planRounds++;
    const job = await ensureLive();
    job.section(`${name} is planning the next round of work`);
    const snapshot = await buildWorkspaceSnapshot(userId);
    const system = `${overseer.systemPrompt}\n\n${OVERSEER_PROTOCOL}\n\nCARRY-ON ROUND (the owner is not in the conversation; they have told you to keep working until there is a snag):\n- Every QUEUED task and runnable loop has already been run. Read the TASK OUTPUTS and LATEST LOOP FINDINGS and decide the next most valuable steps that move the business forward — follow-ups that build on what the agents just produced, gaps, fixes and the next stage of each workstream.\n- Create up to 5 new tasks with CREATE_TASK (each assigned to the best agent); they run automatically straight after.\n- Use SCHEDULE to put later stages on the CALENDAR for the right days, and to give the owner a few concrete USER_ACTION items for the coming days if he has none scheduled.\n- Do NOT repeat or re-create work that already exists in the snapshot, and do not create tasks that only summarise other outputs.\n- If you notice repetitive work or connected apps that could be automated and no SUGGESTED automations are pending, CREATE_TASK for an agent with Connected Apps to use the automation tool's suggest action.\n- If nothing useful is left that doesn't need the owner (keys, money, approvals), return an empty actions block [] and say in one line what you're waiting on.\n- Never use APPROVE or REJECT here. Keep the explanation to three short sentences in British English, then the actions block.\n\n=== LIVE WORKSPACE SNAPSHOT ===\n${snapshot}`;
    const res = await callLLM({ userId, modelTier: overseer.modelTier, model: overseer.model, maxTokens: 2000, stream: true, messages: [{ role: 'system', content: system }, { role: 'user', content: 'Plan and start the next round of work now.' }] });
    if (!res.ok) { log(`${name} couldn't plan the next round: ${await llmErrorMessage(res)}`); stats.failed = true; break; }
    const reply = await readLLMStream(res, c => job.append(c));
    await recordUsage(userId, overseer, reply);
    const plan = reply.replace(/```actions[\s\S]*?```/, '').trim();
    const actions = extractActions(reply).filter(a => a?.type !== 'APPROVE' && a?.type !== 'REJECT');
    if (!actions.some(a => a?.type === 'CREATE_TASK' || a?.type === 'RUN_TASK' || a?.type === 'RUN_LOOP')) {
      if (actions.some(a => a?.type === 'SCHEDULE')) await executeOverseerActions(userId, name, actions, log, '', 0, 60000, stats);
      log(`${name}: ${plan.slice(0, 400) || 'Nothing more to do right now.'}`);
      stopReason = 'idle';
      break;
    }
    report.push(`${name} planned the next round: ${plan.slice(0, 300)}`);
    job.append('\n');
    await executeOverseerActions(userId, name, actions, log, '', Math.max(1, left()), Math.max(60000, deadline - Date.now()), stats);
  }

  const l = h.live;
  if (!l) return; // nothing to do — keep listening quietly
  const [pending, maxed] = await Promise.all([
    prisma.approval.count({ where: { userId, status: 'PENDING' } }),
    prisma.loop.count({ where: { userId, status: 'IDLE', agents: { some: {} } } }).then(async total => total - (await runnableLoops(userId, new Set())).length),
  ]);
  const ending = stats.failed
    ? 'I stopped because something needs looking at (see above) — I carry on as soon as it is sorted or you approve the next item.'
    : stopReason === 'limit'
      ? `Reached the safety limit for one go (${CARRY_ON_MAX_RUNS} runs / ${CARRY_ON_TIME_MS / 60000} minutes) — I pick up again automatically on your next approval, message or run.`
      : 'All current work is done and nothing else useful can run without you — I am listening and will carry on the moment you approve something or say go.';
  const needs = [
    pending ? `${pending} item(s) waiting in your Approvals inbox — approving them restarts work automatically.` : '',
    maxed > 0 ? `${maxed} loop(s) have reached their maximum iterations; raise the limit on the Loops page if you want them to keep going.` : '',
  ].filter(Boolean);
  await l.finish(stats.failed ? 'FAILED' : 'DONE', stats.failed ? 'Stopped on an issue' : undefined);
  const content = `**Carried on ${trigger}** — ${stats.runs} run(s)\n\n${report.map(r => `• ${r}`).join('\n') || '• Nothing needed running.'}\n\n${ending}${needs.length ? `\n\n**Needs you:**\n${needs.map(n => `• ${n}`).join('\n')}` : ''}`;
  if (overseer) await prisma.message.create({ data: { userId, agentId: overseer.id, channel: 'direct', role: 'ASSISTANT', content } });
  await prisma.activityLog.create({ data: { userId, action: 'overseer_carry_on', details: content.slice(0, 4000) } });
}
