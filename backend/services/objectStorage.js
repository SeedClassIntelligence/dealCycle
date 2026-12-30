// ══════════════════════════════════════════════════════════════
// services/objectStorage.js
// Pluggable Durable Document Storage:
//   - Cloudflare R2 / AWS S3 (SigV4 HTTPS, zero external SDKs)
//   - Local disk fallback (backend/storage) for local dev
// ══════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LOCAL_STORAGE_ROOT = path.join(__dirname, '..', 'storage');

function getConfig() {
  const endpoint = (process.env.R2_ENDPOINT || process.env.S3_ENDPOINT || '').replace(/\/$/, '');
  const bucket = process.env.R2_BUCKET || process.env.S3_BUCKET || '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || '';
  const region = process.env.R2_REGION || process.env.AWS_REGION || 'auto';
  const cloudReady = Boolean(endpoint && bucket && accessKeyId && secretAccessKey);
  const provider = cloudReady ? (process.env.R2_ENDPOINT ? 'cloudflare-r2' : 'aws-s3') : 'local-disk';
  return { endpoint, bucket, accessKeyId, secretAccessKey, region, cloudReady, provider };
}

function hmac(key, msg) {
  return crypto.createHmac('sha256', key).update(msg).digest();
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function signS3Request({ method, url, region, accessKeyId, secretAccessKey, body, contentType }) {
  const parsed = new URL(url);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body || Buffer.alloc(0));

  const headers = {
    host: parsed.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) headers['content-type'] = contentType;

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    method,
    parsed.pathname,
    parsed.search ? parsed.search.slice(1) : '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(Buffer.from(canonicalRequest)),
  ].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  headers.Authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return headers;
}

async function putObject(storageKey, buffer, contentType = 'application/octet-stream') {
  const cleanKey = String(storageKey).replace(/^\/+/, '').replace(/\\/g, '/');
  const cfg = getConfig();

  if (cfg.cloudReady) {
    const encodedKey = cleanKey.split('/').map(encodeURIComponent).join('/');
    const url = `${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${encodedKey}`;
    const headers = signS3Request({
      method: 'PUT',
      url,
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      body: buffer,
      contentType,
    });
    const res = await fetch(url, { method: 'PUT', headers, body: buffer });
    if (!res.ok) {
      throw new Error(`Cloud object storage PUT failed (${res.status})`);
    }
    return cleanKey;
  }

  const fullPath = path.join(LOCAL_STORAGE_ROOT, cleanKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  return cleanKey;
}

async function getObject(storageKey) {
  const cleanKey = String(storageKey).replace(/^\/+/, '').replace(/\\/g, '/');
  const cfg = getConfig();

  if (cfg.cloudReady) {
    const encodedKey = cleanKey.split('/').map(encodeURIComponent).join('/');
    const url = `${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${encodedKey}`;
    const headers = signS3Request({
      method: 'GET',
      url,
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    });
    const res = await fetch(url, { method: 'GET', headers });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Cloud object storage GET failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }

  const fullPath = path.join(LOCAL_STORAGE_ROOT, cleanKey);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

function getStorageStatus() {
  const cfg = getConfig();
  return {
    provider: cfg.provider,
    durableCloud: cfg.cloudReady,
    bucket: cfg.cloudReady ? cfg.bucket : 'local:backend/storage',
  };
}

module.exports = {
  putObject,
  getObject,
  getStorageStatus,
  LOCAL_STORAGE_ROOT,
};
