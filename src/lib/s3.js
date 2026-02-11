const { PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { S3Client } = require('@aws-sdk/client-s3');

const region = process.env.AWS_REGION || 'eu-west-3';
const bucket = process.env.S3_BUCKET || 'amzn-s3-expence-logger-bucket';

const s3 = new S3Client({
  region,
  ...(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
    ? {
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        },
      }
    : {}),
});

const PRESIGN_PUT_EXPIRES_IN = 900; // 15 minutes to upload
const PRESIGN_GET_EXPIRES_IN = 3600; // 1 hour for display URLs

/**
 * Generate a unique S3 key for a receipt image.
 * @param {string} [contentType] - e.g. image/jpeg
 * @returns {string} key e.g. receipts/abc123.jpg
 */
function generateReceiptKey(contentType) {
  const ext = contentType && contentType.startsWith('image/')
    ? contentType.replace('image/', '') === 'jpeg'
      ? 'jpg'
      : contentType.replace('image/', '')
    : 'jpg';
  const id = require('crypto').randomUUID();
  return `receipts/${id}.${ext}`;
}

/**
 * Get a presigned PUT URL for direct upload from the client.
 * @param {string} key - S3 object key
 * @param {string} contentType - e.g. image/jpeg
 * @returns {Promise<{ uploadUrl: string, key: string }>}
 */
async function getPresignedPutUrl(key, contentType = 'image/jpeg') {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });
  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: PRESIGN_PUT_EXPIRES_IN });
  return { uploadUrl, key };
}

/**
 * Get a presigned GET URL for viewing a private S3 object.
 * @param {string} key - S3 object key
 * @returns {Promise<string>}
 */
async function getPresignedGetUrl(key) {
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return getSignedUrl(s3, command, { expiresIn: PRESIGN_GET_EXPIRES_IN });
}

/**
 * Check if S3 is configured (credentials and bucket set).
 */
function isS3Configured() {
  return !!(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && bucket);
}

module.exports = {
  s3,
  bucket,
  generateReceiptKey,
  getPresignedPutUrl,
  getPresignedGetUrl,
  isS3Configured,
};
