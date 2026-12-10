export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { heycatch } from '@/lib/heycatch-server';
import { prisma } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { email, password, name } = await request.json();
    if (!email || !password) return NextResponse.json({ error: 'Email and password required' }, { status: 400 });
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return NextResponse.json({ error: 'Email already registered' }, { status: 400 });
    const hashed = await bcrypt.hash(password, 12);
    const settings = await prisma.globalSettings.upsert({ where: { id: 'global' }, create: { id: 'global' }, update: {} });
    const trialEndsAt = new Date(Date.now() + settings.trialDays * 86400000);
    const user = await prisma.user.create({ data: { email, password: hashed, name: name || email.split('@')[0], role: 'MEMBER', trialEndsAt } });
    // Create default agents for new user
    const { DEFAULT_AGENTS } = await import('@/lib/default-agents');
    for (const agent of DEFAULT_AGENTS) {
      await prisma.agent.create({ data: { ...agent, tools: ['web-browsing', 'terminal'], userId: user.id } });
    }
    try {
      await heycatch.setIdentity(user.id, { email: user.email, name: user.name ?? undefined }, { signup_date: user.createdAt.toISOString() });
      await heycatch.trackEvent('signup_completed', {}, { userId: user.id, request });
    } catch (e) { console.error('HeyCatch signup tracking failed:', e); }
    return NextResponse.json({ id: user.id, email: user.email });
  } catch (err: any) {
    console.error('Signup error:', err);
    return NextResponse.json({ error: err?.message ?? 'Signup failed' }, { status: 500 });
  }
}
