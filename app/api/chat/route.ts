export const dynamic = "force-dynamic";
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { callLLM, estimateCost, checkBudget, llmErrorMessage } from '@/lib/llm';
import { detectApprovalNeeded } from '@/lib/approval-gate';
import { buildWorkspaceSnapshot, OVERSEER_PROTOCOL, extractActions, executeOverseerActions, blackboardCtx } from '@/lib/workspace';
import { runToolPhase, toolsPromptLine } from '@/lib/agent-tools';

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
  return new Response(JSON.stringify(msgs.reverse().map(m => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content }))), { headers: { 'Content-Type': 'application/json' } });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  const { agentId, message, channel } = await req.json();
  const agent = await prisma.agent.findFirst({ where: { id: agentId, userId: session.user.id } });
  if (!agent) return new Response(JSON.stringify({ error: 'Agent not found' }), { status: 404 });

  const budgetCheck = await checkBudget(prisma, agent.id, session.user.id);
  if (!budgetCheck.allowed) return new Response(JSON.stringify({ error: budgetCheck.reason }), { status: 429 });

  await prisma.message.create({ data: { userId: session.user.id, agentId, channel: channel || 'direct', role: 'USER', content: message } });

  const history = await prisma.message.findMany({ where: { userId: session.user.id, agentId, channel: channel || 'direct' }, orderBy: { createdAt: 'desc' }, take: 20 }).then(h => h.reverse());
  const memories = await prisma.memory.findMany({ where: { userId: session.user.id, isPinned: true }, take: 5 });
  const memCtx = memories.map((m: any) => m.content).join('\n');

  const overseerCtx = agent.isOverseer ? `\n\n${OVERSEER_PROTOCOL}\n\n=== LIVE WORKSPACE SNAPSHOT ===\n${await buildWorkspaceSnapshot(session.user.id)}` : '';
  const msgs: any[] = [
    { role: 'system', content: `${agent.systemPrompt}\n\nBusiness memory:\n${memCtx}\n\nShared Blackboard (what the other agents have done — build on it):\n${await blackboardCtx(session.user.id, agent.name)}\nRules: ${(agent.rules ?? []).join('; ')}\nTone: ${agent.tone}${toolsPromptLine(agent)}${overseerCtx}` },
    ...history.map((m: any) => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content })),
  ];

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
        const finalMsgs = await runToolPhase({ userId: session.user.id!, agent, messages: msgs, maxSteps: 3, onStep: (label) => { const t = `_${label}_\n`; toolNotes += t; emit({ chunk: t }); } });
        if (toolNotes) { toolNotes += '\n'; emit({ chunk: '\n' }); }
        fullContent = toolNotes;
        const response = await callLLM({ userId: session.user.id!, messages: finalMsgs, modelTier: agent.modelTier, model: agent.model, stream: true, maxTokens: agent.isOverseer ? 4000 : 2000 });
        if (!response.ok) { emit({ status: 'error', message: await llmErrorMessage(response) }); saved = true; return; }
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
          const actions = extractActions(replyText);
          if (actions.length) {
            const send = (t: string) => emit({ chunk: t });
            send('\n\n**Executing plan…**\n');
            const report = await executeOverseerActions(session.user.id, agent.name, actions, (line) => send(`• ${line}\n`), message);
            fullContent += `\n\n**Execution report:**\n${report.map(r => `• ${r}`).join('\n')}`;
          }
        }
        await prisma.message.create({ data: { userId: session.user.id, agentId, channel: channel || 'direct', role: 'ASSISTANT', content: fullContent } });
        saved = true;
        const gate = agent.isOverseer ? null : detectApprovalNeeded(replyText);
        if (gate) {
          await prisma.approval.create({ data: { userId: session.user.id, category: gate as any, title: `${agent.name} requires approval`, description: fullContent, agentName: agent.name } });
        }
        const cost = estimateCost(agent.modelTier, fullContent.length, fullContent.length);
        await prisma.agent.update({ where: { id: agent.id }, data: { budgetUsed: { increment: cost } } });
        await prisma.usageRecord.create({ data: { userId: session.user.id, agentId, model: agent.modelTier, tokensIn: fullContent.length, tokensOut: fullContent.length, costEstimate: cost } });
        await prisma.activityLog.create({ data: { userId: session.user.id, agentId, action: 'chat_message', details: `Chat with ${agent.name}` } });
        emit({ status: 'done' });
      } catch (err: any) {
        console.error('Chat stream failed:', err);
        if (!saved && fullContent.trim()) {
          await prisma.message.create({ data: { userId: session.user.id!, agentId, channel: channel || 'direct', role: 'ASSISTANT', content: `${fullContent}\n\n_(Reply interrupted: ${err?.message ?? 'connection lost'})_` } }).catch(() => {});
        }
        emit({ status: 'error', message: err?.message });
      } finally {
        if (open) { try { controller.close(); } catch {} }
      }
    },
  });

  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' } });
}
