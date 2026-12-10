import { prisma } from '@/lib/db';
import { handleEmailDecision } from './outbound-email';
import { handleAutomationDecision } from './automations';

/**
 * Applies a decision to an approval and moves its linked task on, so an approved
 * item never hits the same gate again.
 */
export async function decideApproval(userId: string, id: string, status: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED', reason?: string | null) {
  const approval = await prisma.approval.findFirst({ where: { id, userId } });
  if (!approval) return null;
  const updated = await prisma.approval.update({ where: { id }, data: { status, reason: reason ?? approval.reason } });
  if (approval.taskId) {
    const task = await prisma.task.findFirst({ where: { id: approval.taskId, userId } });
    if (task && task.status === 'NEEDS_APPROVAL') {
      const data = status === 'APPROVED'
        ? { status: 'NEEDS_REVIEW' as const, result: task.result ?? approval.description }
        : status === 'REJECTED' ? { status: 'PAUSED' as const } : { status: 'QUEUED' as const };
      await prisma.task.update({ where: { id: task.id }, data });
    }
  }
  await prisma.activityLog.create({ data: { userId, taskId: approval.taskId, action: `approval_${status.toLowerCase()}`, details: `${approval.title} — ${status}${reason ? `: ${reason}` : ''}` } });
  // A queued Gmail email is sent only on approval; anything else discards it.
  if (approval.status === 'PENDING') await handleEmailDecision(id, status === 'APPROVED' ? 'APPROVED' : 'REJECTED').catch(e => console.error('email decision failed', e));
  // An automation run waiting on this approval runs (in the background) on approval, or is cancelled.
  if (approval.status === 'PENDING' && status !== 'CHANGES_REQUESTED') handleAutomationDecision(id, status).catch(e => console.error('automation decision failed', e));
  return updated;
}

/**
 * Records a gate for a task output. Returns 'approved' when the user has already
 * approved this task (no new gate), the gate category when a new/updated pending
 * approval was recorded, or null when no gate applies.
 */
export async function recordTaskGate(userId: string, taskId: string, gate: string | null, title: string, content: string, agentName: string, reason?: string): Promise<'approved' | string | null> {
  if (!gate) return null;
  if (reason) content = `Flagged because the output says: "${reason}"\n\n${content}`;
  const approved = await prisma.approval.findFirst({ where: { userId, taskId, status: 'APPROVED' } });
  if (approved) return 'approved';
  const pending = await prisma.approval.findFirst({ where: { userId, taskId, status: 'PENDING' } });
  if (pending) {
    await prisma.approval.update({ where: { id: pending.id }, data: { category: gate as any, description: content, agentName } });
  } else {
    await prisma.approval.create({ data: { userId, taskId, category: gate as any, title: `Approval needed: ${title}`, description: content, agentName } });
  }
  return gate;
}

export const APPROVAL_WORDS = /\b(approve|approved|approving|go ahead|yes|confirm|confirmed|authorise|authorised|authorize|authorized|reject|rejected|decline|declined|deny|denied)\b/i;
