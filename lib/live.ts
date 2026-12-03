import { prisma } from './db';

/** Tracks work in progress (tasks, loops, Overseer reviews) so the Live Work panel can show it as it is written. */
export class LiveJob {
  id: string | null = null;
  private buf = '';
  private lastFlush = 0;
  private flushing: Promise<unknown> | null = null;

  static async start(userId: string, kind: string, title: string, agentName = '', refId?: string) {
    const j = new LiveJob();
    try {
      const row = await prisma.liveJob.create({ data: { userId, kind, title: title.slice(0, 200), agentName, refId } });
      j.id = row.id;
    } catch (e) { console.error('live job start failed', e); }
    return j;
  }

  /** Append text; writes to the database at most every ~1.2s. */
  append(text: string) {
    this.buf += text;
    if (Date.now() - this.lastFlush > 1200 && !this.flushing) this.flush();
  }

  section(label: string) { this.append(`\n\n━━ ${label} ━━\n`); }

  setAgent(agentName: string) {
    if (!this.id) return;
    prisma.liveJob.update({ where: { id: this.id }, data: { agentName } }).catch(e => console.error('live job agent failed', e));
  }

  private flush() {
    if (!this.id) return Promise.resolve();
    this.lastFlush = Date.now();
    const output = this.buf.slice(-60000);
    this.flushing = prisma.liveJob.update({ where: { id: this.id }, data: { output } })
      .catch(e => console.error('live job flush failed', e))
      .finally(() => { this.flushing = null; });
    return this.flushing;
  }

  async finish(status: 'DONE' | 'FAILED', note?: string) {
    if (note) this.buf += `\n\n${note}`;
    if (!this.id) return;
    if (this.flushing) await this.flushing;
    try { await prisma.liveJob.update({ where: { id: this.id }, data: { status, output: this.buf.slice(-60000) } }); } catch (e) { console.error('live job finish failed', e); }
  }
}

/** Reads an OpenAI-style SSE stream, calling onChunk for each piece of text, and returns the full text. */
export async function readLLMStream(res: Response, onChunk: (t: string) => void): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let full = '';
  let partial = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    partial += decoder.decode(value, { stream: true });
    const lines = partial.split('\n');
    partial = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const c = JSON.parse(data).choices?.[0]?.delta?.content ?? '';
        if (c) { full += c; onChunk(c); }
      } catch { /* keep-alive or partial line */ }
    }
  }
  return full;
}

/** Jobs stuck RUNNING for over 15 minutes (e.g. a server restart) are marked as interrupted. */
export async function sweepStaleJobs(userId: string) {
  await prisma.liveJob.updateMany({ where: { userId, status: 'RUNNING', updatedAt: { lt: new Date(Date.now() - 15 * 60 * 1000) } }, data: { status: 'FAILED' } });
}
