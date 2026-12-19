/**
 * Cryptographic JWT Engine
 * Pure Node.js HMAC-SHA256 JWT generator and validator with zero external dependencies.
 */

const crypto = require('crypto');
const { getConfig } = require('../config');

function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

function signToken(payload, options = {}) {
  const config = getConfig();
  const secret = options.secret || config.auth.jwtSecret;
  const expiresInSeconds = options.expiresInSeconds || 900; // 15 minutes default

  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  const claims = {
    ...payload,
    // Normalise subject: some callers pass userId instead of sub.
    ...(payload.sub || !payload.userId ? {} : { sub: payload.userId }),
    // Every token carries issuer/audience/type so verification can reject
    // tokens minted for another purpose or system. Access tokens default
    // to type 'access'; MFA tickets etc. pass their own type in payload.
    iss: payload.iss || 'cogether',
    aud: payload.aud || 'cogether-web',
    type: payload.type || 'access',
    iat: now,
    exp: now + expiresInSeconds,
    jti: payload.jti || crypto.randomBytes(16).toString('hex')
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signingInput}.${signature}`;
}

function verifyToken(token, options = {}) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Token must be a non-empty string' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, error: 'Malformed JWT token structure' };
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  const config = getConfig();
  const secret = options.secret || config.auth.jwtSecret;

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  // Constant-time comparison to prevent timing attacks
  const sigBuffer = Buffer.from(signature);
  const expBuffer = Buffer.from(expectedSignature);
  if (sigBuffer.length !== expBuffer.length || !crypto.timingSafeEqual(sigBuffer, expBuffer)) {
    return { valid: false, error: 'Invalid token cryptographic signature' };
  }

  try {
    const header = JSON.parse(base64UrlDecode(encodedHeader));
    if (header.alg !== 'HS256' || header.typ !== 'JWT') {
      return { valid: false, error: 'Unexpected token header' };
    }
    const claims = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);

    // exp is mandatory: a token without expiry must never be accepted.
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
      return { valid: false, error: 'Token missing required exp claim' };
    }
    if (claims.exp <= now) {
      return { valid: false, error: 'Token has expired', expired: true };
    }
    if (typeof claims.iat === 'number' && claims.iat > now + 60) {
      return { valid: false, error: 'Token issued in the future' };
    }
    if (typeof claims.nbf === 'number' && claims.nbf > now + 60) {
      return { valid: false, error: 'Token not yet valid' };
    }
    const expectedIss = options.issuer || 'cogether';
    const expectedAud = options.audience || 'cogether-web';
    if (claims.iss !== expectedIss) {
      return { valid: false, error: 'Invalid token issuer' };
    }
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audiences.includes(expectedAud)) {
      return { valid: false, error: 'Invalid token audience' };
    }
    if (options.expectedType && claims.type !== options.expectedType) {
      return { valid: false, error: 'Invalid token type' };
    }

    return { valid: true, claims };
  } catch (err) {
    return { valid: false, error: 'Failed to decode token claims JSON' };
  }
}

module.exports = {
  signToken,
  verifyToken,
  base64UrlEncode,
  base64UrlDecode
};
