export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { callLLM, estimateCost, checkBudget, llmErrorMessage } from '@/lib/llm';
import { postToBlackboard, blackboardCtx, continueWork } from '@/lib/workspace';
import { detectApprovalGate } from '@/lib/approval-gate';
import { recordTaskGate } from '@/lib/approvals';
import { LiveJob } from '@/lib/live';
import { runToolPhase, toolsPromptLine } from '@/lib/agent-tools';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const task = await prisma.task.findFirst({ where: { id, userId: session.user.id }, include: { agents: { include: { agent: true } } } });
  if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const agents = task.agents?.map((ta: any) => ta.agent) ?? [];
  if (agents.length === 0) return NextResponse.json({ error: 'No agents assigned' }, { status: 400 });

  await prisma.task.update({ where: { id }, data: { status: 'IN_PROGRESS' } });

  // Use first agent for now (Overseer coordinates in team projects)
  const agent = agents[0];
  const budgetCheck = await checkBudget(prisma, agent.id, session.user.id);
  if (!budgetCheck.allowed) {
    await prisma.task.update({ where: { id }, data: { status: 'PAUSED' } });
    return NextResponse.json({ error: budgetCheck.reason }, { status: 429 });
  }

  const memories = await prisma.memory.findMany({ where: { userId: session.user.id, isPinned: true }, take: 5 });
  const memCtx = memories.map((m: any) => m.content).join('\n');

  const messages: any[] = [
    { role: 'system', content: `${agent.systemPrompt}\n\nRelevant business memory:\n${memCtx}\n\nShared Blackboard (other agents' recent work you should build on):\n${await blackboardCtx(session.user.id, agent.name)}${toolsPromptLine(agent)}\n\nRules: ${(agent.rules ?? []).join('; ')}\nTone: ${agent.tone}` },
    { role: 'user', content: `Task: ${task.title}\nDescription: ${task.description}\nGoal: ${task.goal ?? 'Complete the task'}\nDeliverables: ${(task.deliverables ?? []).join(', ')}` },
  ];

  const live = await LiveJob.start(session.user.id, 'task', task.title, agent.name, id);
  const finalMsgs = await runToolPhase({ userId: session.user.id, agent, messages, onStep: (label, out) => { live.section(label); live.append(out.slice(0, 1200) + '\n'); } });
  const response = await callLLM({ userId: session.user.id, messages: finalMsgs, modelTier: agent.modelTier, model: agent.model, stream: true });
  if (!response.ok) {
    await prisma.task.update({ where: { id }, data: { status: 'QUEUED' } });
    const message = await llmErrorMessage(response);
    await live.finish('FAILED', message);
    return new Response(`data: ${JSON.stringify({ status: 'error', message })}\n\n`, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      const encoder = new TextEncoder();
      let fullContent = '';
      let partialRead = '';
      // Keep working even if the browser disconnects, so Live Work shows the full run.
      const send = (s: string) => { try { controller.enqueue(encoder.encode(s)); } catch {} };
      try {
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
                if (content) live.append(content);
                send(`data: ${JSON.stringify({ chunk: content })}\n\n`);
              } catch {}
            }
          }
        }
        await live.finish('DONE');
        // Check approval gates
        const hit = detectApprovalGate(fullContent);
        const gate = await recordTaskGate(session.user.id, id, hit?.category ?? null, task.title, fullContent, agent.name, hit?.snippet);
        if (gate && gate !== 'approved') {
          await prisma.task.update({ where: { id }, data: { status: 'NEEDS_APPROVAL', result: fullContent } });
        } else {
          await prisma.task.update({ where: { id }, data: { status: 'NEEDS_REVIEW', result: fullContent } });
        }
        const cost = estimateCost(agent.modelTier, fullContent.length, fullContent.length);
        await prisma.agent.update({ where: { id: agent.id }, data: { budgetUsed: { increment: cost } } });
        await prisma.usageRecord.create({ data: { userId: session.user.id, agentId: agent.id, model: agent.modelTier, tokensIn: fullContent.length, tokensOut: fullContent.length, costEstimate: cost } });
        await postToBlackboard(session.user.id, agent.name, `Task: ${task.title}`, fullContent, 'task', id);
        await prisma.activityLog.create({ data: { userId: session.user.id, agentId: agent.id, taskId: id, action: 'task_executed', details: `Agent ${agent.name} completed task "${task.title}"` } });
        send(`data: ${JSON.stringify({ status: 'completed', result: fullContent })}\n\n`);
        continueWork(session.user.id!, `after "${task.title.slice(0, 80)}"`);
      } catch (err: any) {
        await live.finish('FAILED', err?.message);
        send(`data: ${JSON.stringify({ status: 'error', message: err?.message })}\n\n`);
      } finally {
        try { controller.close(); } catch {}
      }
    },
  });

  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' } });
}
