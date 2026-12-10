export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { isConnectorOwner } from '@/lib/owner-connector';
import { makeExcerpt, slugify, toSafeHtml } from '@/lib/blog';

async function owner() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  if (!isConnectorOwner(session.user.id)) return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  return null;
}

async function uniqueSlug(base: string, id?: string) {
  let slug = slugify(base);
  for (let i = 2; ; i++) {
    const hit = await prisma.blogPost.findUnique({ where: { slug }, select: { id: true } });
    if (!hit || hit.id === id) return slug;
    slug = `${slugify(base)}-${i}`;
  }
}

export async function GET() {
  const denied = await owner();
  if (denied) return denied;
  const posts = await prisma.blogPost.findMany({ orderBy: { updatedAt: 'desc' } });
  return NextResponse.json({ posts });
}

export async function POST(req: Request) {
  const denied = await owner();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const { action, id } = body as { action?: string; id?: string };
  try {
    if (action === 'delete' && id) {
      await prisma.blogPost.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }
    if ((action === 'publish' || action === 'unpublish') && id) {
      const post = await prisma.blogPost.update({
        where: { id },
        data: action === 'publish' ? { status: 'PUBLISHED', publishedAt: new Date() } : { status: 'DRAFT' },
      });
      return NextResponse.json({ post });
    }
    if (action === 'save') {
      const title = String(body.title ?? '').trim().slice(0, 200);
      const raw = String(body.content ?? '');
      if (!title || !raw.trim()) return NextResponse.json({ error: 'A title and the article text are both needed.' }, { status: 400 });
      const contentHtml = toSafeHtml(raw);
      const excerpt = String(body.excerpt ?? '').trim().slice(0, 300) || makeExcerpt(contentHtml);
      const slug = await uniqueSlug(String(body.slug ?? '').trim() || title, id);
      const source = String(body.source ?? '').trim().slice(0, 60) || null;
      const post = id
        ? await prisma.blogPost.update({ where: { id }, data: { title, slug, excerpt, contentHtml, source } })
        : await prisma.blogPost.create({ data: { title, slug, excerpt, contentHtml, source } });
      return NextResponse.json({ post });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) {
    console.error('Blog API error:', e);
    return NextResponse.json({ error: e?.message ?? 'Blog update failed' }, { status: 500 });
  }
}
