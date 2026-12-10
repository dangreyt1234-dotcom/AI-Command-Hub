export const dynamic = "force-dynamic";
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { callLLM, estimateCost, llmErrorMessage } from '@/lib/llm';
import { postToBlackboard, blackboardCtx, continueWork } from '@/lib/workspace';
import { LiveJob, readLLMStream } from '@/lib/live';
import { runToolPhase, toolsPromptLine } from '@/lib/agent-tools';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  const { id } = await params;
  const loop = await prisma.loop.findFirst({ where: { id, userId: session.user.id }, include: { agents: { include: { agent: true }, orderBy: { order: 'asc' } }, runs: true } });
  if (!loop) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  if (loop.budgetUsed >= loop.budgetCap) return new Response(JSON.stringify({ error: 'Loop budget cap reached' }), { status: 429 });
  if ((loop.runs?.length ?? 0) >= loop.maxIterations) return new Response(JSON.stringify({ error: 'Max iterations reached' }), { status: 400 });

  await prisma.loop.update({ where: { id }, data: { status: 'RUNNING' } });

  const agents = loop.agents?.map((la: any) => la.agent) ?? [];
  const previousRuns = loop.runs?.map((r: any) => `Iteration ${r.iteration}: ${r.findings}`).join('\n') ?? '';

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (s: string) => { try { controller.enqueue(encoder.encode(s)); } catch {} };
      let allFindings = '';
      const live = await LiveJob.start(session.user.id, 'loop', `${loop.name} (iteration ${(loop.runs?.length ?? 0) + 1})`, '', id);
      try {
        for (const agent of agents) {
          live.setAgent(agent.name);
          live.section(agent.name);
          const msgs = [
            { role: 'system' as const, content: `${agent.systemPrompt}\n\nShared Blackboard (other agents' recent work you should build on):\n${await blackboardCtx(session.user.id, agent.name)}${toolsPromptLine(agent)}` },
            { role: 'user' as const, content: `Loop objective: ${loop.objective}\n\nPrevious iterations:\n${previousRuns}\n\nThis iteration so far:\n${allFindings}\n\nProvide your analysis, findings, and fixes.` },
          ];
          const finalMsgs = await runToolPhase({ userId: session.user.id, agent, messages: msgs, onStep: (label, out) => { live.section(label); live.append(out.slice(0, 1200) + '\n'); } });
          const response = await callLLM({ userId: session.user.id, messages: finalMsgs, modelTier: agent.modelTier, model: agent.model, stream: true });
          if (!response.ok) throw new Error(await llmErrorMessage(response));
          const content = await readLLMStream(response, c => live.append(c));
          allFindings += `[${agent.name}]: ${content}\n\n`;
          const cost = estimateCost(agent.modelTier, content.length, content.length);
          await prisma.agent.update({ where: { id: agent.id }, data: { budgetUsed: { increment: cost } } });
          await prisma.usageRecord.create({ data: { userId: session.user.id, agentId: agent.id, loopId: id, model: agent.modelTier, tokensIn: content.length, tokensOut: content.length, costEstimate: cost } });
          send(`data: ${JSON.stringify({ agent: agent.name, chunk: content })}\n\n`);
        }
        await live.finish('DONE');
        const iteration = (loop.runs?.length ?? 0) + 1;
        const totalCost = agents.length * 0.001;
        await prisma.loopRun.create({ data: { loopId: id, iteration, findings: allFindings, tokensUsed: allFindings.length, costEstimate: totalCost } });
        await postToBlackboard(session.user.id, agents.map((a: any) => a.name).join(', '), `Loop: ${loop.name} (iteration ${iteration})`, allFindings, 'loop', id);
        await prisma.loop.update({ where: { id }, data: { status: 'IDLE', iterationCount: { increment: 1 }, budgetUsed: { increment: totalCost } } });
        await prisma.activityLog.create({ data: { userId: session.user.id, loopId: id, action: 'loop_iteration', details: `Loop "${loop.name}" iteration ${iteration} completed` } });
        send(`data: ${JSON.stringify({ status: 'completed', iteration })}\n\n`);
        continueWork(session.user.id!, `after loop "${loop.name.slice(0, 80)}"`);
      } catch (err: any) {
        await live.finish('FAILED', err?.message);
        await prisma.loop.update({ where: { id }, data: { status: 'IDLE' } });
        send(`data: ${JSON.stringify({ status: 'error', message: err?.message })}\n\n`);
      } finally { try { controller.close(); } catch {} }
    },
  });

  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } });
}
