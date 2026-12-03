import crypto from 'crypto';
import { prisma } from '@/lib/db';

const key = () => crypto.createHash('sha256').update(process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'cc').digest();

export function encrypt(text: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64')).join('.');
}

export function decrypt(payload: string) {
  const [iv, tag, enc] = payload.split('.').map(s => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export async function saveCredential(userId: string, toolId: string, value: string) {
  const v = value.trim();
  await prisma.toolCredential.upsert({
    where: { userId_toolId: { userId, toolId } },
    update: { cipher: encrypt(v), last4: v.slice(-4) },
    create: { userId, toolId, cipher: encrypt(v), last4: v.slice(-4) },
  });
}

export async function getCredential(userId: string, toolId: string): Promise<string | null> {
  const c = await prisma.toolCredential.findUnique({ where: { userId_toolId: { userId, toolId } } });
  if (!c) return null;
  try { return decrypt(c.cipher); } catch { return null; }
}
