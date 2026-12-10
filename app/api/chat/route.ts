export const dynamic = "force-dynamic";
export const maxDuration = 800;
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { callLLM, estimateCost, checkBudget, llmErrorMessage } from '@/lib/llm';
import { detectApprovalNeeded } from '@/lib/approval-gate';
import { buildWorkspaceSnapshot, OVERSEER_PROTOCOL, extractActions, executeOverseerActions, blackboardCtx, continueWork, GO_WORDS } from '@/lib/workspace';
import { APPROVAL_WORDS } from '@/lib/approvals';
import { runToolPhase, toolsPromptLine } from '@/lib/agent-tools';
import { cleanAttachments, extractAttachment, attachmentsForLLM, attachmentsForClient } from '@/lib/attachments';

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  const url = new URL(req.url);
  const agentId = url.searchParams.get('agentId');
  if (!agentId) return new Response(JSON.stringify({ error: 'agentId required' }), { status: 400 });
  const r = await prisma.message.deleteMany({ where: { userId: session.user.id, agentId, channel: url.searchParams.get('channel') || 'direct' } });
  return new Response(JSON.stringify({ ok: true, deleted: r.count }), { headers: { 'Content-Type': 'application/json' } });
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  const url = new URL(req.url);
  const agentId = url.searchParams.get('agentId') ?? '';
  const msgs = await prisma.message.findMany({ where: { userId: session.user.id, agentId, channel: url.searchParams.get('channel') || 'direct' }, orderBy: { createdAt: 'desc' }, take: 50 });
  const out = await Promise.all(msgs.reverse().map(async m => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content, attachments: await attachmentsForClient(m.attachments) })));
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  const body = await req.json();
  const { agentId, channel } = body;
  const attachments = cleanAttachments(session.user.id, body.attachments);
  const message: string = String(body.message ?? '').trim() || (attachments.length ? 'Please look at the attached file(s).' : '');
  if (!message) return new Response(JSON.stringify({ error: 'Message is empty' }), { status: 400 });
  const agent = await prisma.agent.findFirst({ where: { id: agentId, userId: session.user.id } });
  if (!agent) return new Response(JSON.stringify({ error: 'Agent not found' }), { status: 404 });

  const budgetCheck = await checkBudget(prisma, agent.id, session.user.id);
  if (!budgetCheck.allowed) return new Response(JSON.stringify({ error: budgetCheck.reason }), { status: 429 });

  const userMsg = await prisma.message.create({ data: { userId: session.user.id, agentId, channel: channel || 'direct', role: 'USER', content: message, ...(attachments.length ? { attachments: attachments as any } : {}) } });

  const buildMessages = async () => {
    const history = await prisma.message.findMany({ where: { userId: session.user.id!, agentId, channel: channel || 'direct' }, orderBy: { createdAt: 'desc' }, take: 20 }).then(h => h.reverse());
    const memories = await prisma.memory.findMany({ where: { userId: session.user.id!, isPinned: true }, take: 5 });
    const memCtx = memories.map((m: any) => m.content).join('\n');
    const overseerCtx = agent.isOverseer ? `\n\n${OVERSEER_PROTOCOL}\n\n=== LIVE WORKSPACE SNAPSHOT ===\n${await buildWorkspaceSnapshot(session.user.id!)}` : '';
    const fileNote = '\nFiles: the user can attach photos, screenshots, PDFs, documents and text files. Their contents appear inside the user message between [Attached file: …] and [End of …] — read them and use them; never say you cannot see attachments.';
    return [
      { role: 'system', content: `${agent.systemPrompt}\n\nBusiness memory:\n${memCtx}\n\nShared Blackboard (what the other agents have done — build on it):\n${await blackboardCtx(session.user.id!, agent.name)}\nRules: ${(agent.rules ?? []).join('; ')}\nTone: ${agent.tone}${fileNote}${toolsPromptLine(agent)}${overseerCtx}` },
      ...history.map((m: any) => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content + attachmentsForLLM(m.attachments, m.id === userMsg.id ? 15000 : 4000) })),
    ] as any[];
  };

  const stream = new ReadableStream({
    async start(controller) {
      const decoder = new TextDecoder();
      const encoder = new TextEncoder();
      let fullContent = '';
      let partialRead = '';
      // If the phone disconnects (screen lock, app switch), keep working and still save the reply.
      let open = true;
      let saved = false;
      const emit = (obj: any) => { if (!open) return; try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`)); } catch { open = false; } };
      try {
        // Web browsing / terminal steps (only for agents that have those tools enabled).
        let toolNotes = '';
        // Read any attached files first so every agent (even text-only models) can work with them.
        if (attachments.length) {
          for (const a of attachments) {
            const t = `_Reading ${a.name}…_\n`; toolNotes += t; emit({ chunk: t });
            a.extracted = await extractAttachment(a, message);
          }
          await prisma.message.update({ where: { id: userMsg.id }, data: { attachments: attachments as any } });
        }
        const msgs = await buildMessages();
        const finalMsgs = await runToolPhase({ userId: session.user.id!, agent, messages: msgs, maxSteps: 3, onStep: (label) => { const t = `_${label}_\n`; toolNotes += t; emit({ chunk: t }); } });
        if (toolNotes) { toolNotes += '\n'; emit({ chunk: '\n' }); }
        fullContent = toolNotes;
        const response = await callLLM({ userId: session.user.id!, messages: finalMsgs, modelTier: agent.modelTier, model: agent.model, stream: true, maxTokens: agent.isOverseer ? 4000 : 2000 });
        if (!response.ok) {
          const why = await llmErrorMessage(response);
          await prisma.message.create({ data: { userId: session.user.id!, agentId, channel: channel || 'direct', role: 'ASSISTANT', content: `${toolNotes}⚠️ ${agent.name} couldn't reply: ${why}` } }).catch(() => {});
          emit({ status: 'error', message: why }); saved = true; return;
        }
        const reader = response.body?.getReader();
        while (true) {
          const { done, value } = await reader!.read();
          if (done) break;
          partialRead += decoder.decode(value, { stream: true });
          const lines = partialRead.split('\n');
          partialRead = lines.pop() ?? '';
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') continue;
              try {
                const parsed = JSON.parse(data);
                const content = parsed.choices?.[0]?.delta?.content ?? '';
                fullContent += content;
                emit({ chunk: content });
              } catch {}
            }
          }
        }
        const replyText = fullContent.slice(toolNotes.length);
        if (agent.isOverseer) {
          // Standing permission: always carry on with queued work after the plan, even when no actions were listed.
          const actions = extractActions(replyText);
          const send = (t: string) => emit({ chunk: t });
          // Save the reply first so it shows straight away; the execution report is added as each run finishes.
          const msg = await prisma.message.create({ data: { userId: session.user.id, agentId, channel: channel || 'direct', role: 'ASSISTANT', content: `${fullContent}\n\n_Working through the plan and queued tasks — results appear here as each one finishes._` } });
          saved = true;
          send('\n\n**Executing plan and carrying on…**\n');
          const base = fullContent;
          const lines: string[] = [];
          let chain: Promise<unknown> = Promise.resolve();
          const report = await executeOverseerActions(session.user.id, agent.name, actions, (line) => {
            send(`• ${line}\n`);
            if (!line.startsWith('Running ') && !line.startsWith('Carrying on: running')) {
              lines.push(line);
              const content = `${base}\n\n**Execution report (in progress):**\n${lines.map(r => `• ${r}`).join('\n')}`;
              chain = chain.then(() => prisma.message.update({ where: { id: msg.id }, data: { content } })).catch(() => {});
            }
          }, message);
          await chain;
          fullContent = report.length ? `${base}\n\n**Execution report:**\n${report.map(r => `• ${r}`).join('\n')}` : base;
          await prisma.message.update({ where: { id: msg.id }, data: { content: fullContent } });
        } else {
          await prisma.message.create({ data: { userId: session.user.id, agentId, channel: channel || 'direct', role: 'ASSISTANT', content: fullContent } });
          saved = true;
        }
        const gate = agent.isOverseer ? null : detectApprovalNeeded(replyText);
        if (gate) {
          await prisma.approval.create({ data: { userId: session.user.id, category: gate as any, title: `${agent.name} requires approval`, description: fullContent, agentName: agent.name } });
        }
        const cost = estimateCost(agent.modelTier, fullContent.length, fullContent.length);
        await prisma.agent.update({ where: { id: agent.id }, data: { budgetUsed: { increment: cost } } });
        await prisma.usageRecord.create({ data: { userId: session.user.id, agentId, model: agent.modelTier, tokensIn: fullContent.length, tokensOut: fullContent.length, costEstimate: cost } });
        await prisma.activityLog.create({ data: { userId: session.user.id, agentId, action: 'chat_message', details: `Chat with ${agent.name}` } });
        emit({ status: 'done' });
        // Listening: "go", an approval or any actions start the carry-on engine (loops, next rounds) until a snag.
        if (GO_WORDS.test(message) || APPROVAL_WORDS.test(message) || (agent.isOverseer && extractActions(replyText).length)) continueWork(session.user.id!, 'after your message');
      } catch (err: any) {
        console.error('Chat stream failed:', err);
        if (!saved) {
          await prisma.message.create({ data: { userId: session.user.id!, agentId, channel: channel || 'direct', role: 'ASSISTANT', content: `${fullContent.trim() ? `${fullContent}\n\n` : ''}_(Reply interrupted: ${err?.message ?? 'connection lost'} — send your message again to retry.)_` } }).catch(() => {});
        }
        emit({ status: 'error', message: err?.message });
      } finally {
        if (open) { try { controller.close(); } catch {} }
      }
    },
  });

  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' } });
}
