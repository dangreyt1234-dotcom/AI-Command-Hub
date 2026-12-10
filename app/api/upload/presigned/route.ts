export const dynamic = 'force-dynamic';
import { auth } from '@/auth';
import { generatePresignedUploadUrl } from '@/lib/s3';
import { MAX_ATTACHMENT_BYTES, chatFileName } from '@/lib/attachments';

// Files sent to agents in chat are private: stored per user, shown back through short-lived signed links.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const { fileName, contentType, size } = await req.json().catch(() => ({}));
  if (!fileName || typeof fileName !== 'string') return Response.json({ error: 'fileName required' }, { status: 400 });
  if (typeof size === 'number' && size > MAX_ATTACHMENT_BYTES) return Response.json({ error: `Files must be under ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB` }, { status: 413 });
  const { uploadUrl, cloud_storage_path } = await generatePresignedUploadUrl(chatFileName(session.user.id, fileName), contentType || 'application/octet-stream', false);
  return Response.json({ uploadUrl, cloud_storage_path });
}
