import { prisma } from '@/lib/db';
import { callLLM, estimateCost, checkBudget, llmErrorMessage } from '@/lib/llm';
import { detectApprovalGate } from '@/lib/approval-gate';
import { recordTaskGate, decideApproval, APPROVAL_WORDS } from '@/lib/approvals';
import { LiveJob, readLLMStream } from '@/lib/live';
import { runToolPhase, toolsPromptLine } from '@/lib/agent-tools';

const MAX_RUNS_PER_MESSAGE = 6;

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
  return [
    `ACTIVE BUSINESS: ${business ? `${business.name} (stage ${business.stage}) — ${clip(business.description, 200)}${business.goal ? ` Goal: ${clip(business.goal, 150)}` : ''}` : 'none set'}`,
    `OPEN INSTRUCTIONS FOR USER: ${instructions}`,
    `PENDING APPROVALS (${approvals.length}):\n${approvals.map(a => `- approvalId=${a.id} | ${a.category} | "${a.title}" | from ${a.agentName}${a.taskId ? ` | taskId=${a.taskId}` : ''} | ${clip(a.description, 220)}`).join('\n') || '- none'}`,
    `RECENT APPROVAL DECISIONS BY USER (${decided.length}, newest first):\n${decided.slice(0, 15).map(a => `- ${a.status} | ${a.category} | "${a.title}"${a.taskId ? ` | taskId=${a.taskId}` : ''}`).join('\n') || '- none'}`,
    `AGENTS (${agents.length}):\n${agentLines.join('\n')}`,
    `TASKS (${tasks.length}):\n${taskLines.join('\n') || '- none'}`,
    `LOOPS (${loops.length}):\n${loopLines.join('\n') || '- none'}`,
    `TASK OUTPUTS — what each agent actually wrote (${done.length}, newest first; the 12 most recent in full up to 2,500 characters):\n${outputLines.join('\n\n') || '- none yet'}`,
    `LATEST LOOP FINDINGS:\n${loopOutputLines.join('\n\n') || '- none yet'}`,
  ].join('\n\n');
}

export const OVERSEER_PROTOCOL = `You are connected LIVE to the user's Command Centre. The workspace snapshot below is real, current data from the database — the agents, tasks and loops listed ARE the user's actual setup. Never say you cannot see them.

YOU CAN READ EVERY AGENT'S WORK. The TASK OUTPUTS and LATEST LOOP FINDINGS sections contain the actual text each agent produced. Read them and judge the substance yourself (is the code working, is the lead engine sourcing leads, is a checklist ready). Never say you only see titles or statuses, and never create a task just to have another agent summarise outputs you can already read. If an output is cut off or clearly incomplete, say exactly what is missing and re-run or create a follow-up task for that gap.
AGENTS CAN BROWSE AND TEST. Agents with the Web Browsing and Terminal tools search the web, read pages and run checks (HTTP status, DNS, small JavaScript tests) in their own sandbox before answering, so research and verification tasks can be done properly. On the owner's account, agents with Connected Apps can also search and read the owner's Gmail, Google Drive, Google Calendar, GitHub and OneDrive — use this for context (enquiries, documents, schedule, code) instead of asking the user to paste it. These tools only read and test — sending outreach, paying, publishing or signing still goes through the approval gates.

THE SNAPSHOT IS THE SOURCE OF TRUTH. Earlier chat messages and saved memories can be out of date — if they say a task "needs your approval" but the snapshot shows PENDING APPROVALS as none and the task has "approval: APPROVED by user" or status NEEDS_REVIEW, the approval HAS been recorded and the gate is cleared. Do not report a sync problem or ask the user to check the inbox in that case. Task statuses: NEEDS_REVIEW = done and approved/ungated, waiting for the user to read the result; QUEUED = not run yet; NEEDS_APPROVAL = waiting on a pending approval.
The snapshot is taken at the START of each message. Approvals created by runs you start in this message are written to the Approvals inbox immediately but will only appear in your NEXT snapshot — this is expected, not a sync fault. If a task was flagged and the next snapshot shows no pending approval and the task as NEEDS_REVIEW with "approval: APPROVED by user", the user approved it in the inbox. Only claim a fault if a task has status NEEDS_APPROVAL and there is NO pending approval with its taskId.
YOU RUN THE BUSINESS DAY TO DAY. Review all tasks, actions and loops yourself and decide what to do with them: pick the strategy, set priorities, run the work and save your decisions — do NOT ask the user for permission on ordinary operational choices. Afterwards, tell the user what you decided and what happened. Only bring two kinds of thing to the user: (1) API keys, passwords, credentials or tool connections they must set up (use CREATE_INSTRUCTION with plain steps), and (2) money or financial matters plus the hard approval gates below (these go to the Approvals inbox automatically). Everything else you handle and then report.
When the user says "continue", move on to the next QUEUED tasks and runnable loops in priority order (within the run limit); do not re-run NEEDS_REVIEW tasks unless asked.

You can take actions by ending your reply with ONE fenced block exactly like this:
\`\`\`actions
[{"type":"CREATE_TASK","title":"<task>","description":"<what to do>","agentName":"<exact agent name from snapshot>","priority":"URGENT|HIGH|MEDIUM|LOW"},
 {"type":"SET_PRIORITY","taskId":"<id>","priority":"URGENT|HIGH|MEDIUM|LOW"},
 {"type":"RUN_TASK","taskId":"<id>"},
 {"type":"RUN_LOOP","loopId":"<id>"},
 {"type":"SAVE_MEMORY","content":"<fact or decision>","tags":["decision"]},
 {"type":"CREATE_INSTRUCTION","title":"<what the user must do>","steps":["Step 1...","Step 2..."]},
 {"type":"APPROVE","approvalId":"<id>","note":"<user's words>"},
 {"type":"REJECT","approvalId":"<id>","note":"<user's words>"}]
\`\`\`
Rules for actions:
- Use only ids that appear in the snapshot.
- CREATE_TASK: when there is no suitable queued work for the business goal, create the next tasks yourself (max 5 per message) and assign each to the best agent. New tasks are queued; run them on a later review or say so.
- RUN_TASK / RUN_LOOP execute in the order listed; at most ${MAX_RUNS_PER_MESSAGE} runs per message (cost control). If more are needed, run the most important first and tell the user to say "continue" for the next batch.
- Always SET_PRIORITY for every task when asked to organise or prioritise, then run in priority order (foundational → revenue-critical → risk/compliance → growth).
- SAVE_MEMORY your key orchestration decisions.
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

export async function executeTask(userId: string, taskId: string): Promise<string> {
  const task = await prisma.task.findFirst({ where: { id: taskId, userId }, include: { agents: { include: { agent: true } } } });
  if (!task) return `Task ${taskId}: not found`;
  const agent = task.agents[0]?.agent;
  if (!agent) return `"${task.title}": skipped — no agents assigned`;
  const budget = await checkBudget(prisma, agent.id, userId);
  if (!budget.allowed) { await prisma.task.update({ where: { id: taskId }, data: { status: 'PAUSED' } }); return `"${task.title}": paused — ${budget.reason}`; }
  await prisma.task.update({ where: { id: taskId }, data: { status: 'IN_PROGRESS' } });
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
  const res = await callLLM({ userId, modelTier: agent.modelTier, model: agent.model, stream: true, messages: taskMsgs });
  if (!res.ok) { const msg = await llmErrorMessage(res); await live.finish('FAILED', msg); await prisma.task.update({ where: { id: taskId }, data: { status: 'QUEUED' } }); return `"${task.title}": failed — ${msg}`; }
  let content = '';
  try { content = await readLLMStream(res, c => live.append(c)); }
  catch (e: any) { await live.finish('FAILED', e?.message); await prisma.task.update({ where: { id: taskId }, data: { status: 'QUEUED' } }); return `"${task.title}": failed — ${e?.message ?? 'stream error'}`; }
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

export async function executeOverseerActions(userId: string, overseerName: string, actions: any[], onProgress: (line: string) => void, userMessage = '', maxRuns = MAX_RUNS_PER_MESSAGE): Promise<string[]> {
  const report: string[] = [];
  let runs = 0;
  let created = 0;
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
        if (runs >= maxRuns) { log(`Run limit reached — the rest will be picked up on the next review (or say "continue").`); break; }
        runs++;
        onProgress(`Running ${a.type === 'RUN_TASK' ? 'task' : 'loop'}…`);
        const out = a.type === 'RUN_TASK' ? await executeTask(userId, a.taskId) : await executeLoop(userId, a.loopId);
        log(out);
      } else if (a.type === 'SAVE_MEMORY' && a.content) {
        await prisma.memory.create({ data: { userId, content: String(a.content), tags: Array.isArray(a.tags) ? a.tags.map(String) : ['overseer'], source: overseerName } });
        log(`Saved to memory: ${String(a.content).slice(0, 80)}`);
      } else if (a.type === 'CREATE_INSTRUCTION' && a.title && Array.isArray(a.steps)) {
        await prisma.instruction.create({ data: { userId, title: String(a.title), steps: a.steps.map(String), agentName: overseerName } });
        log(`Instruction for you added: ${a.title}`);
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
  await prisma.activityLog.create({ data: { userId, action: 'overseer_orchestration', details: report.join('\n').slice(0, 4000) || 'No actions' } });
  return report;
}

const AUTOPILOT_RUNS = 3;

/**
 * Overseer autopilot: reviews every task, loop, output and Blackboard note, decides and acts by itself
 * (priorities, runs, memory, instructions), then writes the briefing for the user. Approvals are never
 * decided here (no user message is passed, so APPROVE/REJECT are always skipped).
 */
export async function runOverseerReview(userId: string): Promise<{ ok: true; content: string } | { ok: false; error: string; status: number }> {
  const overseer = await prisma.agent.findFirst({ where: { userId, isOverseer: true } });
  if (!overseer) return { ok: false, error: 'No Overseer agent found', status: 400 };
  const budget = await checkBudget(prisma, overseer.id, userId);
  if (!budget.allowed) return { ok: false, error: `Overseer can't run: ${budget.reason}. Raise its budget on the Agents page.`, status: 402 };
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
- Review every task, loop, output and instruction below and decide what happens next yourself. Choose the strategy, create the next tasks if the queue is empty (CREATE_TASK), set priorities, run the next most valuable QUEUED tasks or runnable loops (at most ${AUTOPILOT_RUNS} runs), and SAVE_MEMORY your decisions.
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
  if (actions.length) live.section('Carrying out decisions');
  const report = actions.length ? await executeOverseerActions(userId, overseer.name, actions, l => live.append(`• ${l}\n`), '', AUTOPILOT_RUNS) : [];
  await live.finish('DONE');
  const content = `${reply.replace(/```actions[\s\S]*?```/, '').trim()}${report.length ? `\n\n## Actions I took during this review\n${report.map(r => `• ${r}`).join('\n')}` : ''}`;
  const cost = estimateCost(overseer.modelTier, system.length + outputs.length, reply.length);
  await prisma.agent.update({ where: { id: overseer.id }, data: { budgetUsed: { increment: cost } } });
  await prisma.usageRecord.create({ data: { userId, agentId: overseer.id, model: overseer.model ?? overseer.modelTier, tokensIn: system.length + outputs.length, tokensOut: reply.length, costEstimate: cost } });
  await prisma.briefing.create({ data: { userId, content } });
  await prisma.message.create({ data: { userId, agentId: overseer.id, channel: 'direct', role: 'ASSISTANT', content: `**Overseer review & briefing**\n\n${content}` } });
  await postToBlackboard(userId, overseer.name, 'Overseer review & decisions', content, 'briefing');
  return { ok: true, content };
}
