/**
 * Storage Abstraction Service
 * Implements S3-compatible cloud object storage (AWS S3, Cloudflare R2, Supabase)
 * with zero-dependency local disk storage fallback for development and self-hosted deployments.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getConfig } = require('../../packages/config');
const { logger } = require('../../packages/observability');

const ALLOWED_MIME_TYPES = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

class StorageService {
  constructor() {
    this.localUploadDir = path.join(__dirname, '../../client/public/uploads/avatars');
    this._ensureLocalDir();
  }

  _ensureLocalDir() {
    try {
      if (!fs.existsSync(this.localUploadDir)) {
        fs.mkdirSync(this.localUploadDir, { recursive: true });
      }
    } catch (err) {
      logger.warn('Could not initialize local upload directory', { error: err.message });
    }
  }

  isS3Configured() {
    const config = getConfig();
    const s3 = config.storage?.s3 || {};
    const placeholder = (v) => !v || /your_|placeholder|example|changeme/i.test(String(v));
    return (
      (config.storage?.provider === 's3' || config.storage?.provider === 'r2') &&
      !placeholder(s3.bucket) &&
      !placeholder(s3.accessKeyId) &&
      !placeholder(s3.secretAccessKey)
    );
  }

  // Verify magic bytes match the declared image type; never trust the
  // client-supplied MIME type alone for uploaded files.
  _detectImageType(buffer) {
    if (!buffer || buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
    if (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a') return 'image/gif';
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    return null;
  }

  /**
   * Upload an avatar image buffer or base64 string
   * @param {string} userId - User UUID
   * @param {Buffer|string} fileData - Binary buffer or data URL
   * @param {string} [mimeType] - Detected or declared MIME type
   * @returns {Promise<{ success: boolean, url?: string, error?: string }>}
   */
  async uploadAvatar(userId, fileData, mimeType = 'image/jpeg') {
    if (!userId) {
      return { success: false, error: 'USER_ID_REQUIRED' };
    }

    let buffer;
    let finalMime = mimeType;

    if (typeof fileData === 'string') {
      const match = fileData.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
      if (match) {
        finalMime = match[1];
        buffer = Buffer.from(match[2], 'base64');
      } else {
        buffer = Buffer.from(fileData, 'base64');
      }
    } else if (Buffer.isBuffer(fileData)) {
      buffer = fileData;
    } else {
      return { success: false, error: 'INVALID_FILE_DATA', message: 'Expected Buffer or base64 string' };
    }

    // Size validation
    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      return { success: false, error: 'FILE_TOO_LARGE', message: 'File exceeds maximum 5MB size limit' };
    }

    // MIME type validation against actual file signature (magic bytes).
    const detectedMime = this._detectImageType(buffer);
    if (!detectedMime) {
      return {
        success: false,
        error: 'UNSUPPORTED_MEDIA_TYPE',
        message: `Supported formats: ${Object.keys(ALLOWED_MIME_TYPES).join(', ')}`
      };
    }
    finalMime = detectedMime;
    const ext = ALLOWED_MIME_TYPES[finalMime];

    const uniqueSuffix = crypto.randomBytes(8).toString('hex');
    // userId comes from a signed token, but never let it shape a path.
    const safeUserId = String(userId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'user';
    const filename = `avatar_${safeUserId}_${uniqueSuffix}.${ext}`;

    // 1. Cloud object storage, only when explicitly configured.
    // No S3/R2 SDK is wired into this service yet, so fail loudly instead
    // of fabricating a public URL for an object that was never uploaded.
    if (this.isS3Configured()) {
      logger.error('Cloud storage provider configured but no S3/R2 client is wired; refusing to fake upload success', { userId });
      return {
        success: false,
        error: 'STORAGE_NOT_IMPLEMENTED',
        message: 'Cloud object storage is configured but not yet implemented; avatar was not uploaded.'
      };
    }

    // 2. Local disk storage
    this._ensureLocalDir();
    const filePath = path.join(this.localUploadDir, filename);
    fs.writeFileSync(filePath, buffer);

    const publicUrl = `/uploads/avatars/${filename}`;
    logger.info('Avatar stored to local static storage', { userId, filename, sizeBytes: buffer.length });

    return {
      success: true,
      url: publicUrl,
      provider: 'local_disk',
      filename
    };
  }
}

const storageService = new StorageService();

module.exports = {
  StorageService,
  storageService,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES
};
