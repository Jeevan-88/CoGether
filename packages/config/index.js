/**
 * CoGether Configuration Module
 * Validates runtime environment variables, enforces production requirements,
 * and prevents secret leakage.
 */

function loadConfig(env = process.env) {
  const nodeEnv = (env.NODE_ENV || 'development').toLowerCase();
  const isProd = nodeEnv === 'production';
  const isStaging = nodeEnv === 'staging' || env.STAGING === 'true';
  const isProdOrStaging = isProd || isStaging;
  const isTest = nodeEnv === 'test';

  const port = parseInt(env.PORT || '3001', 10);
  if (isNaN(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT configuration: ${env.PORT}`);
  }

  // Enforce strong secrets in production and staging
  const DEV_FALLBACK_SECRETS = new Set([
    'cogether-dev-fallback-secret-never-use-in-production-32bytes-min!',
    'cogether-dev-otp-hmac-key-never-use-in-production-32bytes!',
    'cogether-dev-mfa-aes256-key-32b-min!!'
  ]);
  if (isProdOrStaging) {
    for (const [name, value] of [['JWT_SECRET', env.JWT_SECRET], ['OTP_HMAC_KEY', env.OTP_HMAC_KEY || env.OTP_SECRET], ['MFA_ENCRYPTION_KEY', env.MFA_ENCRYPTION_KEY]]) {
      if (value && DEV_FALLBACK_SECRETS.has(value)) {
        throw new Error(`FATAL: ${name} is set to the public development fallback value; generate a fresh secret`);
      }
    }
    // Google redirect URI must be the exact HTTPS callback registered in
    // Google Cloud Console; a localhost default in prod is a config bug
    // that silently breaks (or worse, misdirects) the OAuth flow.
    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_REDIRECT_URI && !env.GOOGLE_REDIRECT_URI.startsWith('https://')) {
      throw new Error('FATAL: GOOGLE_REDIRECT_URI must be an https:// URL in production/staging');
    }
    if (env.GOOGLE_CLIENT_ID && !env.GOOGLE_REDIRECT_URI) {
      throw new Error('FATAL: GOOGLE_REDIRECT_URI is required when GOOGLE_CLIENT_ID is set in production/staging');
    }
    // Upstash/remote Redis must use TLS (rediss://); plaintext redis:// to
    // a non-local host leaks rate-limit/session data and credentials.
    if (env.REDIS_URL && env.REDIS_URL.startsWith('redis://')) {
      try {
        const host = new URL(env.REDIS_URL).hostname;
        if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
          throw new Error('FATAL: REDIS_URL must use rediss:// (TLS) for non-local hosts in production/staging');
        }
      } catch (e) {
        if (e.message.startsWith('FATAL')) throw e;
        throw new Error('FATAL: REDIS_URL is not a valid URL');
      }
    }
  }

  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) {
    if (isProdOrStaging) {
      throw new Error('FATAL: JWT_SECRET environment variable is required in production/staging');
    }
    jwtSecret = 'cogether-dev-fallback-secret-never-use-in-production-32bytes-min!';
  } else if (isProdOrStaging && Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('FATAL: JWT_SECRET must be at least 32 bytes in production/staging');
  }

  let otpHmacKey = env.OTP_HMAC_KEY || env.OTP_SECRET;
  if (!otpHmacKey) {
    if (isProdOrStaging) {
      throw new Error('FATAL: OTP_HMAC_KEY (or OTP_SECRET) environment variable is required in production/staging');
    }
    otpHmacKey = 'cogether-dev-otp-hmac-key-never-use-in-production-32bytes!';
  } else if (isProdOrStaging && Buffer.byteLength(otpHmacKey, 'utf8') < 32) {
    throw new Error('FATAL: OTP_HMAC_KEY (or OTP_SECRET) must be at least 32 bytes in production/staging');
  }

  let mfaEncryptionKey = env.MFA_ENCRYPTION_KEY;
  if (!mfaEncryptionKey) {
    if (isProdOrStaging) {
      throw new Error('FATAL: MFA_ENCRYPTION_KEY environment variable is required in production/staging');
    }
    mfaEncryptionKey = 'cogether-dev-mfa-aes256-key-32b-min!!'; // Exactly 32 bytes
  } else if (isProdOrStaging && Buffer.byteLength(mfaEncryptionKey, 'utf8') !== 32) {
    throw new Error('FATAL: MFA_ENCRYPTION_KEY must be exactly 32 bytes in production/staging');
  }

  let defaultHost = '127.0.0.1';
  let defaultPgPort = 5432;
  let defaultRedisPort = 6379;

  if (process.platform === 'win32' && !env.DATABASE_URL && !env.CI) {
    try {
      const { ensureWslBridge } = require('./wslBridge');
      const bridge = ensureWslBridge();
      defaultPgPort = bridge.pgPort;
      defaultRedisPort = bridge.redisPort;
    } catch (_e) {}
  }

  let databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    if (isProdOrStaging) {
      throw new Error('FATAL: DATABASE_URL environment variable is required in production/staging');
    }
    databaseUrl = `postgresql://cogether_user:cogether_secret_dev_pass@${defaultHost}:${defaultPgPort}/cogether_db`;
  }

  let redisUrl = env.REDIS_URL;
  if (!redisUrl) {
    if (isProdOrStaging && env.REDIS_ENABLED !== 'false') {
      throw new Error('FATAL: REDIS_URL environment variable is required in production/staging when Redis is enabled');
    }
    redisUrl = `redis://${defaultHost}:${defaultRedisPort}`;
  }

  let corsOrigin = env.CORS_ORIGIN;
  if (!corsOrigin) {
    if (isProdOrStaging) {
      throw new Error('FATAL: CORS_ORIGIN environment variable with explicit origin(s) is required in production/staging');
    }
    corsOrigin = 'http://localhost:5173';
  } else if (isProdOrStaging && (corsOrigin === '*' || corsOrigin.split(',').map((s) => s.trim()).includes('*'))) {
    throw new Error('FATAL: Wildcard CORS_ORIGIN (*) is strictly prohibited in production/staging');
  }

  const config = {
    env: nodeEnv,
    isProd,
    isStaging,
    isTest,
    server: {
      port,
      host: env.HOST || '0.0.0.0',
      corsOrigin
    },
    auth: {
      jwtSecret,
      jwtExpiresIn: env.JWT_EXPIRES_IN || '15m',
      jwtExpiresInSeconds: parseInt(env.JWT_EXPIRES_IN_SECONDS || '900', 10),
      refreshTokenExpiresInSeconds: parseInt(env.REFRESH_TOKEN_EXPIRES_IN_SECONDS || '604800', 10),
      guestExpiresIn: env.GUEST_EXPIRES_IN || '24h',
      otpHmacKey,
      otpSalt: otpHmacKey, // For backward compatibility with legacy references
      otpExpiresInSeconds: parseInt(env.OTP_EXPIRES_IN_SECONDS || '600', 10),
      otpMaxAttempts: parseInt(env.OTP_MAX_ATTEMPTS || '5', 10),
      otpResendIntervalSeconds: parseInt(env.OTP_RESEND_INTERVAL_SECONDS || '60', 10),
      mfaEncryptionKey,
      password: {
        minLength: 8,
        maxLength: 128, // OWASP length limit before hashing to prevent DoS
        argon2: {
          memoryCost: 65536, // 64 MB (OWASP recommended)
          timeCost: 3,       // 3 iterations (OWASP recommended)
          parallelism: 4     // 4 threads (OWASP recommended)
        }
      },
      google: {
        clientId: env.GOOGLE_CLIENT_ID || null,
        clientSecret: env.GOOGLE_CLIENT_SECRET || null,
        redirectUri: env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/v1/auth/google/callback'
      },
      email: {
        provider: env.EMAIL_PROVIDER || (env.RESEND_API_KEY ? 'resend' : 'console_test'),
        apiKey: env.RESEND_API_KEY || env.SENDGRID_API_KEY || null,
        fromEmail: env.FROM_EMAIL || env.EMAIL_FROM || 'CoGether <noreply@cogether.tech>',
        smtpHost: env.SMTP_HOST || null,
        smtpPort: parseInt(env.SMTP_PORT || '587', 10),
        smtpUser: env.SMTP_USER || null,
        smtpPass: env.SMTP_PASS || null
      },
      clientUrl: env.CLIENT_URL || 'http://localhost:5173',
      cookieSecret: env.COOKIE_SECRET || jwtSecret,
      invites: {
        defaultMaxUses: parseInt(env.INVITE_DEFAULT_MAX_USES || '10', 10),
        defaultExpiresInHours: parseInt(env.INVITE_DEFAULT_EXPIRES_HOURS || '48', 10),
        maxAllowedUses: parseInt(env.INVITE_MAX_ALLOWED_USES || '100', 10),
        allowSelfRedemption: false
      }
    },
    database: {
      url: databaseUrl,
      // Supabase (direct or pooler) requires TLS; never let a missing
      // DATABASE_SSL silently downgrade that connection to plaintext.
      ssl: env.DATABASE_SSL === 'true' || /supabase\.(co|com)/.test(databaseUrl || ''),
      // Verify the DB server certificate by default. Only set
      // DATABASE_SSL_REJECT_UNAUTHORIZED=false for a provider whose CA you
      // cannot supply via DATABASE_SSL_CA (accepts MITM risk knowingly).
      sslRejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
      sslCa: env.DATABASE_SSL_CA ? env.DATABASE_SSL_CA.replace(/\\n/g, '\n') : null,
      // Default 5: the API runs on a 1 GB Lightsail instance and Supabase
      // transaction pooling (port 6543) multiplexes server-side; a large
      // local pool only queues memory. Raise via DATABASE_POOL_MAX only
      // with measured need (see docs/auth-hardening-audit.md).
      poolMax: parseInt(env.DATABASE_POOL_MAX || '5', 10),
      poolIdleTimeoutMs: parseInt(env.DATABASE_IDLE_TIMEOUT_MS || '30000', 10)
    },
    redis: {
      url: redisUrl,
      enabled: env.REDIS_ENABLED !== 'false'
    },
    storage: {
      // Explicit opt-in only: the mere presence of S3_BUCKET (e.g. copied
      // from .env.example) must never flip storage to a cloud provider.
      provider: (env.STORAGE_PROVIDER || 'local').toLowerCase(),
      s3: {
        bucket: env.S3_BUCKET || null,
        region: env.S3_REGION || 'us-east-1',
        endpoint: env.S3_ENDPOINT || null,
        accessKeyId: env.AWS_ACCESS_KEY_ID || null,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY || null,
        publicUrlBase: env.S3_PUBLIC_URL_BASE || null
      }
    },
    observability: {
      serviceName: env.SERVICE_NAME || 'cogether-platform',
      logLevel: env.LOG_LEVEL || (isProd ? 'info' : 'debug')
    }
  };

  return Object.freeze(config);
}

let activeConfig = null;

function getConfig() {
  if (!activeConfig) {
    activeConfig = loadConfig();
  }
  return activeConfig;
}

/**
 * Returns a sanitized copy of configuration with secrets masked for safe logging.
 */
function getSanitizedConfig(cfg = getConfig()) {
  return {
    ...cfg,
    auth: {
      ...cfg.auth,
      jwtSecret: '***REDACTED***',
      otpHmacKey: '***REDACTED***',
      otpSalt: '***REDACTED***',
      mfaEncryptionKey: '***REDACTED***',
      cookieSecret: '***REDACTED***',
      google: {
        ...cfg.auth.google,
        clientSecret: cfg.auth.google.clientSecret ? '***REDACTED***' : null
      },
      email: {
        ...cfg.auth.email,
        apiKey: cfg.auth.email.apiKey ? '***REDACTED***' : null,
        smtpPass: cfg.auth.email.smtpPass ? '***REDACTED***' : null
      }
    },
    storage: {
      ...cfg.storage,
      s3: {
        ...cfg.storage?.s3,
        secretAccessKey: cfg.storage?.s3?.secretAccessKey ? '***REDACTED***' : null
      }
    },
    database: {
      ...cfg.database,
      url: cfg.database?.url ? cfg.database.url.replace(/:([^:@]+)@/, ':***REDACTED***@') : null
    },
    redis: {
      ...cfg.redis,
      url: cfg.redis?.url ? cfg.redis.url.replace(/:([^:@]+)@/, ':***REDACTED***@') : null
    }
  };
}

module.exports = {
  loadConfig,
  getConfig,
  getSanitizedConfig
};
