import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createS3Client, getBucketConfig } from './aws-config';

function shouldServeInline(contentType: string): boolean {
  // image/svg+xml excluded — SVGs can execute embedded scripts (XSS risk)
  return (contentType.startsWith('image/') && contentType !== 'image/svg+xml')
    || contentType.startsWith('video/')
    || contentType.startsWith('audio/');
}

const s3 = createS3Client();

export async function generatePresignedUploadUrl(fileName: string, contentType: string, isPublic = false) {
  const { bucketName, folderPrefix } = getBucketConfig();
  const cloud_storage_path = isPublic ? `${folderPrefix}public/uploads/${Date.now()}-${fileName}` : `${folderPrefix}uploads/${Date.now()}-${fileName}`;
  const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: bucketName, Key: cloud_storage_path, ContentType: contentType }), { expiresIn: 3600 });
  return { uploadUrl, cloud_storage_path };
}

export async function getFileUrl(cloud_storage_path: string, contentType: string, isPublic = false) {
  const { bucketName } = getBucketConfig();
  if (isPublic) {
    const region = process.env.AWS_REGION ?? 'us-west-2';
    return `https://${bucketName}.s3.${region}.amazonaws.com/${cloud_storage_path.split('/').map(encodeURIComponent).join('/')}`;
  }
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucketName, Key: cloud_storage_path, ResponseContentDisposition: shouldServeInline(contentType) ? 'inline' : 'attachment' }), { expiresIn: 3600 });
}

/** Server-side read of a stored file (used so agents can read what was sent to them). */
export async function readFileBytes(cloud_storage_path: string): Promise<Buffer> {
  const { bucketName } = getBucketConfig();
  const r = await s3.send(new GetObjectCommand({ Bucket: bucketName, Key: cloud_storage_path }));
  return Buffer.from(await r.Body!.transformToByteArray());
}

export async function deleteFile(cloud_storage_path: string) {
  const { bucketName } = getBucketConfig();
  await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: cloud_storage_path }));
}
