import { readFileBytes, getFileUrl } from './s3';

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
const VISION_MODEL = 'gpt-5.4-mini';
const MAX_TEXT = 15000;

export interface Attachment {
  cloud_storage_path: string;
  isPublic: boolean;
  name: string;
  contentType: string;
  size: number;
  extracted?: string;
}

const safeName = (n: string) => n.replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, '_').slice(-80) || 'file';
export const chatFileName = (userId: string, name: string) => `chat-${userId}-${safeName(name)}`;

/** Only accept files this user uploaded through the chat upload route. */
export function cleanAttachments(userId: string, raw: unknown): Attachment[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_ATTACHMENTS).filter((a: any) =>
    a && typeof a.cloud_storage_path === 'string' && a.cloud_storage_path.includes(`-chat-${userId}-`) && !a.cloud_storage_path.includes('..'),
  ).map((a: any) => ({
    cloud_storage_path: a.cloud_storage_path, isPublic: false,
    name: String(a.name || 'file').slice(0, 120), contentType: String(a.contentType || 'application/octet-stream').slice(0, 100),
    size: Number(a.size) || 0,
  }));
}

const TEXT_EXT = /\.(txt|md|csv|tsv|json|xml|html?|css|js|jsx|ts|tsx|py|sql|yaml|yml|log|ini|env\.example)$/i;
const isText = (a: Attachment) => a.contentType.startsWith('text/') || /json|xml|csv|javascript|yaml/.test(a.contentType) || TEXT_EXT.test(a.name);
const isImage = (a: Attachment) => a.contentType.startsWith('image/') && a.contentType !== 'image/svg+xml';
const isDoc = (a: Attachment) => /pdf|word|officedocument|msword|excel|powerpoint|rtf|opendocument/.test(a.contentType) || /\.(pdf|docx?|xlsx?|pptx?|rtf|odt)$/i.test(a.name);

async function askVision(content: any[]): Promise<string> {
  const res = await fetch('https://apps.abacus.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.ABACUSAI_API_KEY ?? ''}` },
    body: JSON.stringify({ model: VISION_MODEL, max_tokens: 3000, messages: [{ role: 'user', content }] }),
  });
  if (!res.ok) throw new Error(`reader returned ${res.status}`);
  const j = await res.json();
  return String(j?.choices?.[0]?.message?.content ?? '').trim();
}

/** Turn a sent file into text the agent can work with (any agent model, including text-only ones). */
export async function extractAttachment(a: Attachment, question: string): Promise<string> {
  try {
    const bytes = await readFileBytes(a.cloud_storage_path);
    if (isText(a)) {
      const t = bytes.toString('utf8');
      return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT)}\n…[truncated, ${t.length} characters in total]` : t;
    }
    const ask = `The user sent this file to an AI business agent with the message: "${question.slice(0, 500) || '(no message)'}".\nDescribe it thoroughly for the agent: transcribe ALL visible text word-for-word (headings, numbers, prices, error messages, table rows), then describe what it shows and anything relevant to the user's message. Be factual; do not guess unreadable parts.`;
    const dataUrl = `data:${a.contentType};base64,${bytes.toString('base64')}`;
    if (isImage(a)) return (await askVision([{ type: 'text', text: ask }, { type: 'image_url', image_url: { url: dataUrl } }])).slice(0, MAX_TEXT);
    if (isDoc(a)) return (await askVision([{ type: 'text', text: ask }, { type: 'file', file: { filename: a.name, file_data: dataUrl } }])).slice(0, MAX_TEXT);
    return '(This file type cannot be read automatically — only its name and type are known.)';
  } catch (e: any) {
    console.error('Attachment read failed:', a.name, e);
    return `(Could not read this file: ${e?.message ?? 'unknown error'})`;
  }
}

/** Text the LLM sees for a message's attachments. */
export function attachmentsForLLM(list: unknown, limit = MAX_TEXT): string {
  if (!Array.isArray(list) || !list.length) return '';
  return list.map((a: any) => `\n\n[Attached file: ${a.name} (${a.contentType}, ${Math.round((a.size || 0) / 1024)} KB)]\n${String(a.extracted ?? '(not read yet)').slice(0, limit)}\n[End of ${a.name}]`).join('');
}

/** What the chat screen gets: names, types and short-lived links — never the storage paths' signing secrets. */
export async function attachmentsForClient(list: unknown) {
  if (!Array.isArray(list) || !list.length) return undefined;
  return Promise.all(list.map(async (a: any) => ({
    name: a.name, contentType: a.contentType, size: a.size,
    url: await getFileUrl(a.cloud_storage_path, a.contentType, false).catch(() => null),
  })));
}
