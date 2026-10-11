// Cloudflare R2 storage for backup files. R2 speaks the S3 protocol, so the S3 client is used.
const REQUIRED = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'];

const missingStorageConfig = () => REQUIRED.filter((key) => !String(process.env[key] || '').trim());

let cached = null;
const client = () => {
  if (cached) return cached;
  const { S3Client } = require('@aws-sdk/client-s3');
  cached = new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim()
    }
  });
  return cached;
};

const bucket = () => process.env.R2_BUCKET.trim();

const upload = async (key, body) => {
  const { Upload } = require('@aws-sdk/lib-storage');
  await new Upload({
    client: client(),
    params: { Bucket: bucket(), Key: key, Body: body, ContentType: 'application/octet-stream' },
    queueSize: 2,
    partSize: 8 * 1024 * 1024
  }).done();
};

const download = async (key) => {
  const { GetObjectCommand } = require('@aws-sdk/client-s3');
  const result = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  return result.Body;
};

const remove = async (key) => {
  const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
  await client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
};

// Newest first. Used by the restore script to show what is in the bucket when the history is gone.
const list = async (prefix) => {
  const { ListObjectsV2Command } = require('@aws-sdk/client-s3');
  const files = [];
  let token;
  do {
    const page = await client().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }));
    for (const item of page.Contents || []) files.push({ key: item.Key, sizeBytes: item.Size, modifiedAt: item.LastModified });
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
};

module.exports = { missingStorageConfig, upload, download, remove, list };
