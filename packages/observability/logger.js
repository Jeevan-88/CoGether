/**
 * CoGether Structured JSON Logger
 * Formats every log entry as single-line JSON adhering to OpenTelemetry standards.
 */

const LOG_LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

const SENSITIVE_KEY_RE = /(password|passwd|otp|token|secret|authorization|cookie|api[-_]?key|credential|private[-_]?key|recovery[-_]?code|challenge)/i;
// Values that look like bearer/JWT/OTP-bearing URLs inside free-text
// messages (e.g. a reset link) must never reach log storage.
const SENSITIVE_TEXT_RES = [
  /([?&](?:token|otp|code|challenge|password)=)[^&\s"']+/gi,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]+/g,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g
];

function redactValue(value, depth = 0) {
  if (depth > 6) return '[REDACTED_DEPTH]';
  if (typeof value === 'string') {
    let out = value;
    for (const re of SENSITIVE_TEXT_RES) out = out.replace(re, (m, p1) => (p1 ? `${p1}[REDACTED]` : '[REDACTED]'));
    return out;
  }
  if (Array.isArray(value)) return value.map((v) => redactValue(v, depth + 1));
  if (value && typeof value === 'object') {
    if (value instanceof Error) return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : redactValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

class StructuredLogger {
  constructor(context = {}) {
    this.context = {
      service: context.service || 'cogether-platform',
      environment: context.environment || process.env.NODE_ENV || 'development',
      ...context
    };
    this.minLevel = LOG_LEVELS[process.env.LOG_LEVEL?.toLowerCase()] || LOG_LEVELS.info;
  }

  child(extraContext = {}) {
    return new StructuredLogger({
      ...this.context,
      ...extraContext
    });
  }

  log(level, message, extra = {}) {
    if ((LOG_LEVELS[level] || 20) < this.minLevel) return;

    const safeExtra = redactValue(extra || {});
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message: redactValue(String(message)),
      ...this.context,
      ...safeExtra
    };

    if (extra && extra.error instanceof Error) {
      entry.error = {
        name: extra.error.name,
        message: redactValue(extra.error.message),
        stack: redactValue(extra.error.stack || ''),
        code: extra.error.code
      };
      delete entry.extraError;
    }

    const output = JSON.stringify(entry);
    if (level === 'error') {
      process.stderr.write(output + '\n');
    } else {
      process.stdout.write(output + '\n');
    }
  }

  debug(msg, extra) { this.log('debug', msg, extra); }
  info(msg, extra) { this.log('info', msg, extra); }
  warn(msg, extra) { this.log('warn', msg, extra); }
  error(msg, extra) { this.log('error', msg, extra); }
}

const defaultLogger = new StructuredLogger();

module.exports = {
  StructuredLogger,
  redactValue,
  logger: defaultLogger
};
