import { prisma } from './db';
import { getOwnerConnectorToken, isConnectorOwner } from './owner-connector';

const EMAIL_RE = /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z]{2,}$/i;
const DAILY_LIMIT = 100;

/**
 * An agent asks to send one email from the owner's Gmail. Nothing is sent here: it creates a
 * CUSTOMER_CONTACT approval, and the email only goes out when the owner approves it.
 */
export async function requestEmail(userId: string, agentName: string, c: { to?: string; subject?: string; body?: string }): Promise<string> {
  if (!isConnectorOwner(userId)) return 'Email sending is only available on the owner account.';
  const to = (c.to ?? '').trim().toLowerCase();
  const subject = (c.subject ?? '').trim().slice(0, 200);
  let body = (c.body ?? '').trim().slice(0, 10000);
  // Every agent email carries a simple opt-out line (UK PECR / GDPR good practice).
  if (!/unsubscribe|opt[- ]?out|prefer not to hear/i.test(body)) body += '\n\n--\nIf you would prefer not to hear from me again, just reply and let me know.';
  if (!EMAIL_RE.test(to)) return `"${to}" is not a valid email address — nothing was queued.`;
  if (!subject || (c.body ?? '').trim().length < 20) return 'An email needs a subject and a proper body — nothing was queued.';
  const unsub = await prisma.subscriber.findUnique({ where: { email: to } });
  if (unsub?.status === 'UNSUBSCRIBED') return `${to} has unsubscribed — do not contact them. Nothing was queued.`;
  const dupe = await prisma.outboundEmail.findFirst({ where: { userId, to, status: { in: ['PENDING', 'SENT'] }, createdAt: { gte: new Date(Date.now() - 14 * 864e5) } } });
  if (dupe) return `An email to ${to} is already ${dupe.status === 'SENT' ? 'sent' : 'waiting for approval'} (within the last 14 days) — not queued again.`;
  const today = await prisma.outboundEmail.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 864e5) } } });
  if (today >= DAILY_LIMIT) return `Daily limit reached (${DAILY_LIMIT} email requests in 24 hours) — nothing was queued.`;
  const approval = await prisma.approval.create({
    data: {
      userId, agentName, category: 'CUSTOMER_CONTACT',
      title: `Send email to ${to}: ${subject}`.slice(0, 250),
      description: `Approving this sends the email below from your connected Gmail, exactly as written. Reject to discard it.\n\nTo: ${to}\nSubject: ${subject}\n\n${body}`,
    },
  });
  await prisma.outboundEmail.create({ data: { userId, approvalId: approval.id, agentName, to, subject, body } });
  return `Queued for the owner's approval (approvalId=${approval.id}). The email to ${to} will be sent from the owner's Gmail only if they approve it in the Approvals inbox.`;
}

const b64url = (s: string) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);

/** Called when an approval is decided. Sends (approved) or discards (rejected) a linked email. */
export async function handleEmailDecision(approvalId: string, status: string): Promise<void> {
  const email = await prisma.outboundEmail.findUnique({ where: { approvalId } });
  if (!email || email.status !== 'PENDING') return;
  if (status === 'REJECTED') { await prisma.outboundEmail.update({ where: { id: email.id }, data: { status: 'REJECTED' } }); return; }
  if (status !== 'APPROVED') return;
  // Claim it first so a double click can never send twice.
  const claimed = await prisma.outboundEmail.updateMany({ where: { id: email.id, status: 'PENDING' }, data: { status: 'SENDING' } });
  if (!claimed.count) return;
  const fail = async (error: string) => {
    await prisma.outboundEmail.update({ where: { id: email.id }, data: { status: 'FAILED', error } });
    await prisma.approval.update({ where: { id: approvalId }, data: { reason: `Not sent: ${error}` } }).catch(() => {});
  };
  const t = await getOwnerConnectorToken('GMAILUSER');
  if (!t.ok) return fail(t.status === 400 ? 'Gmail is not connected' : `Could not reach Gmail (${t.error})`);
  const raw = [`To: ${email.to}`, `Subject: ${encHeader(email.subject)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(email.body, 'utf8').toString('base64')].join('\r\n');
  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST', headers: { Authorization: `Bearer ${t.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: b64url(raw) }), signal: AbortSignal.timeout(20_000),
    });
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) return fail(`Gmail returned ${res.status}${j?.error?.message ? `: ${j.error.message}` : ''}`);
    await prisma.outboundEmail.update({ where: { id: email.id }, data: { status: 'SENT', gmailId: j.id ?? null, sentAt: new Date() } });
    await prisma.approval.update({ where: { id: approvalId }, data: { reason: `Sent from your Gmail at ${new Date().toLocaleString('en-GB', { timeZone: 'Europe/London' })}` } }).catch(() => {});
  } catch (e: any) {
    await fail(e?.name === 'TimeoutError' ? 'Gmail timed out' : 'Gmail request failed');
  }
}
