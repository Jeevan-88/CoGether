/**
 * Database Client Manager
 * Manages PostgreSQL connection pool, health checks, and fallback simulation for offline dev.
 */

const crypto = require('crypto');
const { getConfig } = require('../config');
const { logger } = require('../observability');

class DatabaseClient {
  constructor() {
    this.pool = null;
    this.isConnected = false;
    this.isSimulated = false;

    // In-memory relational tables for local dev / sandbox simulation
    this._simulatedTables = {
      users: new Map(),
      emails: new Map(),
      profiles: new Map(),
      preferences: new Map(),
      entitlements: new Map(),
      verification_tokens: new Map(),
      sessions: new Map(),
      guest_sessions: new Map(),
      email_otps: new Map(),
      login_challenges: new Map(),
      user_mfa: new Map(),
      user_mfa_recovery_codes: new Map(),
      identities: new Map(),
      costudy_progress: new Map(),
      telemetry_events: []
    };

    this._init();
  }

  _init() {
    const config = getConfig();
    let pg;
    try {
      pg = require('pg');
    } catch (e) {
      try {
        const path = require('path');
        pg = require(require.resolve('pg', { paths: [path.join(__dirname, '../../server'), path.join(__dirname, '../..')] }));
      } catch (e2) {}
    }

    if (pg && config.database.url) {
      try {
        const { Pool } = pg;
        this.pool = new Pool({
          connectionString: config.database.url.replace(/([?&])sslmode=[^&]*/g, '$1').replace(/[?&]$/, ''),
          max: config.database.poolMax,
          idleTimeoutMillis: config.database.poolIdleTimeoutMs,
          ssl: config.database.ssl
            ? {
                rejectUnauthorized: config.database.sslRejectUnauthorized !== false,
                ...(config.database.sslCa ? { ca: config.database.sslCa } : {})
              }
            : false
        });

        this.pool.on('error', (err) => {
          logger.error('PostgreSQL Pool background error', { error: err });
          this.isConnected = false;
        });
      } catch (err) {
        if (config.env === 'production' || config.env === 'staging' || process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
          throw new Error(`FATAL: PostgreSQL pool creation failed in ${config.env}: ${err.message}`);
        }
        logger.warn('PostgreSQL pool creation failed; enabling simulated store for local dev', { error: err });
        this.isSimulated = true;
      }
    } else {
      if (config.env === 'production' || config.env === 'staging' || process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
        throw new Error('FATAL: PostgreSQL connection string is required in staging/production environment.');
      }
      this.isSimulated = true;
      logger.info('PostgreSQL driver or URL not active; operating in fallback dev simulation mode');
    }
  }

  _isConnectionError(err) {
    if (!err) return false;
    const msg = String(err.message || '');
    const code = String(err.code || '');
    return (
      ['ECONNREFUSED', 'EACCES', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01', '57P03'].includes(code) ||
      msg.includes('Connection terminated') ||
      msg.includes('connect E') ||
      msg.includes('timeout expired')
    );
  }

  async query(text, params = []) {
    const config = getConfig();
    if (this.pool && !this.isSimulated) {
      const start = Date.now();
      try {
        const res = await this.pool.query(text, params);
        const duration = Date.now() - start;
        logger.debug('Executed DB query', { text, duration, rows: res.rowCount });
        return res;
      } catch (err) {
        const isDevLike =
          config.env !== 'production' &&
          config.env !== 'staging' &&
          process.env.NODE_ENV !== 'production' &&
          process.env.NODE_ENV !== 'staging' &&
          !process.env.CI;
        if (isDevLike && this._isConnectionError(err)) {
          logger.warn('PostgreSQL connection unreachable; switching to simulated dev store', { error: err.message });
          this.isSimulated = true;
          return this._handleSimulatedQuery(text, params);
        }
        logger.error('DB query error', { text, error: err.message });
        throw err;
      }
    }

    // Fallback simulation mode
    if (config.env === 'production' || config.env === 'staging' || process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
      throw new Error('FATAL: Database queries cannot run in simulated fallback mode in staging/production.');
    }
    return this._handleSimulatedQuery(text, params);
  }

  _handleSimulatedQuery(text, params = []) {
    const cleanSql = text.trim();
    logger.debug('[Simulated DB] query execution', { sql: cleanSql.slice(0, 80) });


    // ── EMAIL OTPS + LOGIN CHALLENGES (dev simulation only) ──
    // Without these, request-otp "succeeded" but stored nothing and
    // verify-otp could never find a code in local dev.
    if (cleanSql.includes('identity.email_otps')) {
      const otps = this._simulatedTables.email_otps;
      if (cleanSql.startsWith('INSERT INTO identity.email_otps')) {
        const cols = (cleanSql.match(/\(([^)]+)\)\s*VALUES/i)?.[1] || '')
          .split(',').map((c) => c.trim());
        const record = { id: crypto.randomUUID(), consumed_at: null, attempt_count: 0, created_at: new Date() };
        // VALUES may mix literals ('login', 0, NOW()+interval) with $n params;
        // only $n tokens consume a param, in order.
        const valuesClause = cleanSql.slice(cleanSql.search(/VALUES/i));
        const tokens = [];
        let depth = 0; let cur = '';
        for (const ch of valuesClause.slice(valuesClause.indexOf('(') + 1)) {
          if (ch === '(') depth++;
          if (ch === ')') { if (depth === 0) break; depth--; }
          if (ch === ',' && depth === 0) { tokens.push(cur.trim()); cur = ''; continue; }
          cur += ch;
        }
        if (cur.trim()) tokens.push(cur.trim());
        cols.forEach((col, i) => {
          const tok = tokens[i] || '';
          const m = tok.match(/^\$(\d+)$/);
          if (col === 'expires_at') {
            const ttlParam = tok.match(/\$(\d+)/);
            record.expires_at = new Date(Date.now() + Number(ttlParam ? params[Number(ttlParam[1]) - 1] : 600) * 1000);
          } else if (m) {
            record[col] = params[Number(m[1]) - 1];
          } else if (/^'.*'$/.test(tok)) {
            record[col] = tok.slice(1, -1);
          } else if (/^\d+$/.test(tok)) {
            record[col] = Number(tok);
          }
        });
        otps.set(record.id, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const email = String(params[0] || '').toLowerCase();
        let rows = Array.from(otps.values())
          .filter((o) => (o.email_normalized || '').toLowerCase() === email && !o.consumed_at)
          .sort((a, b) => b.created_at - a.created_at);
        if (cleanSql.includes('created_at >')) {
          const secs = Number(params[1] || 60);
          rows = rows.filter((o) => Date.now() - o.created_at.getTime() < secs * 1000);
        } else if (cleanSql.includes('purpose = $2')) {
          rows = rows.filter((o) => o.purpose === params[1]);
        }
        return { rows: rows.slice(0, 1), rowCount: rows.length ? 1 : 0 };
      }
      if (cleanSql.startsWith('UPDATE identity.email_otps')) {
        let n = 0;
        const updatedRows = [];
        for (const o of otps.values()) {
          if (cleanSql.includes('attempt_count = $1')) {
            if (o.id === params[1]) { o.attempt_count = params[0]; n++; }
          } else if (cleanSql.includes('attempt_count = attempt_count + 1')) {
            if (o.id === params[0]) { o.attempt_count = (o.attempt_count || 0) + 1; n++; }
          } else if (cleanSql.includes('WHERE id = $1')) {
            if (o.id === params[0] && !o.consumed_at) {
              o.consumed_at = new Date(); n++; updatedRows.push({ id: o.id });
            }
          } else if (!o.consumed_at && (o.email_normalized || '').toLowerCase() === String(params[0] || '').toLowerCase()) {
            if (cleanSql.includes('purpose = $2') && o.purpose !== params[1]) continue;
            if (cleanSql.includes("purpose = 'login'") && o.purpose !== 'login') continue;
            if (cleanSql.includes('id != $2') && o.id === params[1]) continue;
            o.consumed_at = new Date(); n++;
          }
        }
        return { rows: updatedRows, rowCount: n };
      }
      if (cleanSql.startsWith('DELETE FROM identity.email_otps')) {
        let n = 0;
        for (const [id, o] of otps) {
          if (o.id === params[0] || ((o.email_normalized || '').toLowerCase() === String(params[0] || '').toLowerCase() && o.otp_hash === params[1])) {
            otps.delete(id); n++;
          }
        }
        return { rows: [], rowCount: n };
      }
    }
    if (cleanSql.includes('identity.login_challenges')) {
      const chs = this._simulatedTables.login_challenges;
      if (cleanSql.startsWith('INSERT INTO identity.login_challenges')) {
        const record = {
          id: crypto.randomUUID(), challenge_token: params[0], user_id: params[1],
          email_normalized: params[2], otp_id: params[3],
          expires_at: new Date(Date.now() + Number(params[4] || 600) * 1000),
          consumed_at: null, created_at: new Date()
        };
        chs.set(record.id, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const row = Array.from(chs.values()).find((c) => c.challenge_token === params[0]);
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (cleanSql.startsWith('UPDATE identity.login_challenges')) {
        let n = 0;
        for (const c of chs.values()) {
          if (cleanSql.includes('otp_id = $1')) { if (c.id === params[1]) { c.otp_id = params[0]; n++; } }
          else if (cleanSql.includes('WHERE id = $1')) { if (c.id === params[0]) { c.consumed_at = new Date(); n++; } }
          else if (!c.consumed_at && (c.user_id === params[0] || (c.email_normalized || '').toLowerCase() === String(params[1] || '').toLowerCase())) { c.consumed_at = new Date(); n++; }
        }
        return { rows: [], rowCount: n };
      }
      if (cleanSql.startsWith('DELETE FROM identity.login_challenges')) {
        let n = 0;
        for (const [id, c] of chs) if (c.challenge_token === params[0]) { chs.delete(id); n++; }
        return { rows: [], rowCount: n };
      }
    }

    // ── USERS TABLE ──
    if (cleanSql.includes('identity.users')) {
      // 1. SELECT by email or id
      if (cleanSql.startsWith('SELECT') && cleanSql.includes('WHERE email = $1')) {
        const email = String(params[0] || '').toLowerCase();
        const user = Array.from(this._simulatedTables.users.values()).find(
          (u) => (u.email || '').toLowerCase() === email
        );
        return { rows: user ? [user] : [], rowCount: user ? 1 : 0 };
      }
      if (cleanSql.startsWith('SELECT') && cleanSql.includes('email_normalized = $1')) {
        const email = String(params[0] || '').toLowerCase();
        let user = Array.from(this._simulatedTables.users.values()).find(
          (u) => (u.email || '').toLowerCase() === email
        );
        if (!user) {
          const emailRow = Array.from(this._simulatedTables.emails.values()).find(
            (e) => (e.email_normalized || '').toLowerCase() === email
          );
          if (emailRow) user = this._simulatedTables.users.get(emailRow.user_id);
        }
        if (user) {
          const prof = this._simulatedTables.profiles.get(user.id);
          return { rows: [{ ...user, user_id: user.id, first_name: prof?.first_name || null }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      }
      if (cleanSql.startsWith('SELECT') && (cleanSql.includes('WHERE u.id = $1') || cleanSql.includes('WHERE id = $1'))) {
        const userId = params[0];
        const user = this._simulatedTables.users.get(userId);
        if (user) {
          const prof = this._simulatedTables.profiles.get(userId);
          return { rows: [{ ...user, user_id: user.id, first_name: prof?.first_name || null }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      }

      // 2. INSERT user (column-aware: callers pass params in different orders)
      if (cleanSql.startsWith('INSERT INTO identity.users')) {
        const cols = (cleanSql.match(/\(([^)]+)\)\s*VALUES/i)?.[1] || '')
          .split(',').map((c) => c.trim());
        const byCol = {};
        let pi = 0;
        for (const col of cols) {
          // Literal values in VALUES (e.g. 'active', TRUE, NOW()) consume no param;
          // approximate by only consuming params for known parameterised columns.
          if (['email', 'name', 'display_name', 'password_hash', 'role', 'username'].includes(col)) {
            byCol[col] = params[pi++];
          }
        }
        const email = String(byCol.email || params.find((x) => typeof x === 'string' && x.includes('@')) || '').toLowerCase();
        const name = byCol.name || byCol.display_name || null;
        const displayName = byCol.display_name || byCol.name || null;
        const passwordHash = byCol.password_hash || null;
        const role = byCol.role || 'USER';

        const record = {
          id: crypto.randomUUID(),
          email,
          name,
          display_name: displayName,
          password_hash: passwordHash,
          is_verified: cleanSql.includes('is_verified') && /TRUE/i.test(cleanSql),
          onboarding_completed: false,
          onboarding_interest: null,
          role,
          status: 'active',
          failed_login_attempts: 0,
          lock_until: null,
          lockout_until: null,
          last_login_at: null,
          created_at: new Date(),
          updated_at: new Date()
        };
        this._simulatedTables.users.set(record.id, record);
        return { rows: [record], rowCount: 1 };
      }

      // 3. UPDATE user (lockout, reset attempts, verify, reset password, onboarding)
      if (cleanSql.startsWith('UPDATE identity.users')) {
        let user = null;
        if (cleanSql.includes('WHERE id = $')) {
          const idParam = params[params.length - 1];
          user = this._simulatedTables.users.get(idParam);
        }
        if (!user) {
          let email = null;
          for (const p of params) {
            if (typeof p === 'string' && p.includes('@')) {
              email = p.toLowerCase();
            }
          }
          user = Array.from(this._simulatedTables.users.values()).find(
            (u) => (u.email || '').toLowerCase() === email
          );
        }
        if (user) {
          if (cleanSql.includes('failed_login_attempts = failed_login_attempts + 1')) {
            user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
          }
          const failedMatch = cleanSql.match(/failed_login_attempts = \$(\d+)/);
          if (failedMatch) {
            user.failed_login_attempts = params[Number(failedMatch[1]) - 1];
          }
          if (/lockout_until = NOW\(\) \+/.test(cleanSql) || /lock_until = NOW\(\) \+/.test(cleanSql)) {
            const intervalParam = params.find((x) => typeof x === 'string' && /minute/.test(x));
            const mins = intervalParam ? parseInt(intervalParam, 10) || 1 : 1;
            const until = new Date(Date.now() + mins * 60 * 1000);
            user.lockout_until = until;
            user.lock_until = until;
          }
          if (cleanSql.includes('mfa_enabled = true')) user.mfa_enabled = true;
          if (cleanSql.includes('mfa_enabled = false')) user.mfa_enabled = false;
          if (cleanSql.includes('password_hash = NULL')) user.password_hash = null;
          if (cleanSql.includes('is_verified = FALSE') || cleanSql.includes('is_verified = false')) user.is_verified = false;
          if (cleanSql.includes('lock_until = $1')) {
            user.lock_until = params[0];
            user.lockout_until = params[0];
          }
          if (cleanSql.includes('failed_login_attempts = 0')) {
            user.failed_login_attempts = 0;
            user.lock_until = null;
            user.lockout_until = null;
          }
          if (cleanSql.includes('is_verified = TRUE')) {
            user.is_verified = true;
          }
          if (cleanSql.includes('onboarding_completed = TRUE')) {
            user.onboarding_completed = true;
            if (typeof params[0] === 'string' && !cleanSql.includes('WHERE id = $1')) {
              user.onboarding_interest = params[0];
            }
          }
          if (cleanSql.includes('last_login_at = NOW()')) {
            user.last_login_at = new Date();
          }
          if (cleanSql.includes('password_hash = $1')) {
            user.password_hash = params[0];
          }
          user.updated_at = new Date();
          return { rows: [user], rowCount: 1 };
        }
      }
      if (cleanSql.startsWith('DELETE FROM identity.users')) {
        const id = params[0];
        this._simulatedTables.users.delete(id);
        this._simulatedTables.profiles.delete(id);
        this._simulatedTables.preferences.delete(id);
        this._simulatedTables.entitlements.delete(id);
        this._simulatedTables.emails.delete(id);
        return { rows: [], rowCount: 1 };
      }
    }

    // ── EMAILS TABLE ──
    if (cleanSql.includes('identity.emails')) {
      if (cleanSql.startsWith('INSERT INTO identity.emails')) {
        const userId = params[0];
        const emailNorm = String(params[1] || '').toLowerCase();
        // Column-aware: verified_at may be NOW(), a $param, or NULL.
        // (Previously params[2] — is_primary — made every email verified.)
        const cols = (cleanSql.match(/\(([^)]+)\)\s*VALUES/i)?.[1] || '')
          .split(',').map((c) => c.trim());
        const valuesPart = cleanSql.slice(cleanSql.search(/VALUES/i));
        let verifiedAt = null;
        const vIdx = cols.indexOf('verified_at');
        if (vIdx >= 0) {
          if (/ON CONFLICT[\s\S]*verified_at = NOW\(\)/i.test(cleanSql) && /verified_at[^)]*NOW\(\)/i.test(valuesPart)) {
            verifiedAt = new Date();
          } else if (/\bNOW\(\)/i.test(valuesPart.split(',')[vIdx] || '')) {
            verifiedAt = new Date();
          } else {
            // Count $params before this column to find its param index.
            const before = valuesPart.split(',').slice(0, vIdx).join(',');
            const paramCount = (before.match(/\$\d+/g) || []).length;
            const tok = (valuesPart.split(',')[vIdx] || '').trim();
            const paramTok = tok.match(/\$(\d+)/);
            if (paramTok) {
              const v = params[Number(paramTok[1]) - 1];
              verifiedAt = v ? new Date(v) : null;
            } else if (paramCount >= 0 && cols[vIdx] === 'verified_at' && /NULL/i.test(tok)) {
              verifiedAt = null;
            }
          }
        }
        const existing = Array.from(this._simulatedTables.emails.values())
          .find((e) => e.email_normalized === emailNorm);
        if (existing && /DO UPDATE SET verified_at = NOW\(\)/i.test(cleanSql)) {
          existing.verified_at = new Date();
          return { rows: [existing], rowCount: 1 };
        }
        if (existing && /DO NOTHING/i.test(cleanSql)) {
          return { rows: [], rowCount: 0 };
        }
        const record = {
          user_id: userId,
          email_normalized: emailNorm,
          is_primary: true,
          verified_at: verifiedAt
        };
        this._simulatedTables.emails.set(userId, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const val = String(params[0] || '').toLowerCase();
        let row =
          this._simulatedTables.emails.get(params[0]) ||
          Array.from(this._simulatedTables.emails.values()).find((e) => e.email_normalized === val);
        if (row && cleanSql.includes('verified_at IS NOT NULL') && !row.verified_at) row = null;
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (cleanSql.startsWith('UPDATE identity.emails')) {
        const emailNorm = String(params[0] || '').toLowerCase();
        for (const row of this._simulatedTables.emails.values()) {
          if (row.email_normalized === emailNorm || row.user_id === params[0]) {
            row.verified_at = new Date();
          }
        }
        return { rows: [], rowCount: 1 };
      }
    }

    // ── PROFILES TABLE ──
    if (cleanSql.includes('identity.profiles')) {
      if (cleanSql.startsWith('INSERT INTO identity.profiles')) {
        const cols = (cleanSql.match(/\(([^)]+)\)\s*VALUES/i)?.[1] || '')
          .split(',').map((c) => c.trim());
        const byCol = {};
        cols.forEach((col, i) => { if (i < params.length) byCol[col] = params[i]; });
        const userId = byCol.user_id || params[0];
        const username = byCol.username || params[1];
        const displayName = byCol.display_name || params[2];
        const avatarUrl = byCol.avatar_url || null;
        const primaryInterest = byCol.primary_interest || null;
        const existing = this._simulatedTables.profiles.get(userId);
        const record = existing
          ? {
              ...existing,
              username: username || existing.username,
              display_name: displayName || existing.display_name,
              avatar_url: avatarUrl !== undefined ? avatarUrl : existing.avatar_url,
              primary_interest: primaryInterest || existing.primary_interest,
              updated_at: new Date()
            }
          : {
              user_id: userId,
              username,
              display_name: displayName,
              avatar_url: avatarUrl,
              first_name: byCol.first_name || null,
              last_name: byCol.last_name || null,
              username_normalized: byCol.username_normalized || String(username || '').toLowerCase(),
              avatar_config: byCol.avatar_config ? (typeof byCol.avatar_config === 'string' ? JSON.parse(byCol.avatar_config) : byCol.avatar_config) : null,
              bio: byCol.bio || null,
              avatar_config_json: { seed: username || userId },
              primary_interest: primaryInterest,
              updated_at: new Date()
            };
        this._simulatedTables.profiles.set(userId, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const userId = params[0];
        if (cleanSql.includes('username_normalized = $1') || cleanSql.includes('username = $1')) {
          const uname = String(params[0] || '').toLowerCase();
          const hit = Array.from(this._simulatedTables.profiles.values()).find(
            (p) => (p.username || '').toLowerCase() === uname && p.user_id !== params[1]
          );
          return { rows: hit ? [hit] : [], rowCount: hit ? 1 : 0 };
        }
        const profile = this._simulatedTables.profiles.get(userId);
        return { rows: profile ? [profile] : [], rowCount: profile ? 1 : 0 };
      }
      if (cleanSql.startsWith('UPDATE identity.profiles')) {
        const userId = params[params.length - 1];
        const existing = this._simulatedTables.profiles.get(userId) || { user_id: userId };
        // Column-aware: SET col = $n assignments (profileService sends 8 fields + user_id)
        const setClause = cleanSql.split(/WHERE/i)[0];
        for (const m of setClause.matchAll(/(\w+)\s*=\s*\$(\d+)/g)) {
          const col = m[1]; const val = params[Number(m[2]) - 1];
          if (val === undefined) continue;
          existing[col] = col === 'avatar_config' && typeof val === 'string'
            ? JSON.parse(val)
            : val;
        }
        existing.updated_at = new Date();
        this._simulatedTables.profiles.set(userId, existing);
        return { rows: [existing], rowCount: 1 };
      }
    }

    // ── PREFERENCES TABLE ──
    if (cleanSql.includes('identity.preferences')) {
      if (cleanSql.startsWith('INSERT INTO identity.preferences')) {
        const userId = params[0];
        const existing = this._simulatedTables.preferences.get(userId) || {
          user_id: userId,
          theme: 'obsidian',
          cam_auto_merge: true,
          cam_size: 'M',
          notifications_enabled: true
        };
        this._simulatedTables.preferences.set(userId, existing);
        return { rows: [existing], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const pref = this._simulatedTables.preferences.get(params[0]);
        return { rows: pref ? [pref] : [], rowCount: pref ? 1 : 0 };
      }
    }

    // ── ENTITLEMENTS TABLE ──
    if (cleanSql.includes('identity.entitlements')) {
      if (cleanSql.startsWith('INSERT INTO identity.entitlements')) {
        const userId = params[0];
        const isPro = cleanSql.includes('KEYPASS_PRO');
        const record = isPro
          ? {
              user_id: userId,
              tier: 'KEYPASS_PRO',
              plan_code: 'keypass_monthly',
              status: 'active',
              expires_at: params[1] || null,
              payment_provider: params[2] || 'sandbox_preview',
              payment_reference: params[3] || null,
              amount_inr: params[4] || 49,
              updated_at: new Date()
            }
          : this._simulatedTables.entitlements.get(userId) || {
              user_id: userId,
              tier: 'FREE',
              plan_code: 'free',
              status: 'active',
              expires_at: null,
              updated_at: new Date()
            };
        this._simulatedTables.entitlements.set(userId, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const ent = this._simulatedTables.entitlements.get(params[0]);
        return { rows: ent ? [ent] : [], rowCount: ent ? 1 : 0 };
      }
    }

    // ── COSTUDY PROGRESS TABLE ──
    if (cleanSql.includes('social.costudy_progress')) {
      const userId = params[0];
      if (cleanSql.startsWith('SELECT')) {
        const row = this._simulatedTables.costudy_progress.get(userId);
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      const record = {
        user_id: userId,
        xp: params[1] ?? 0,
        streak_days: params[2] ?? 0,
        level: params[3] ?? 1,
        active_mission: params[4] ?? null,
        updated_at: new Date()
      };
      this._simulatedTables.costudy_progress.set(userId, record);
      return { rows: [record], rowCount: 1 };
    }

    // ── VERIFICATION TOKENS TABLE ──
    if (cleanSql.includes('identity.verification_tokens')) {
      // 1. INSERT token
      if (cleanSql.startsWith('INSERT INTO identity.verification_tokens')) {
        const identifier = String(params[0] || '').toLowerCase();
        const token = params[1];
        const type = cleanSql.includes('PASSWORD_RESET') ? 'PASSWORD_RESET' : 'EMAIL_VERIFY';
        const id = crypto.randomUUID();
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const record = { id, identifier, token, type, expires_at: expiresAt, created_at: new Date() };
        this._simulatedTables.verification_tokens.set(id, record);
        return { rows: [record], rowCount: 1 };
      }

      // 2. SELECT token
      if (cleanSql.startsWith('SELECT')) {
        const identifier = String(params[0] || '').toLowerCase();
        const token = params[1];
        const typeFilter = cleanSql.includes('PASSWORD_RESET') ? 'PASSWORD_RESET'
          : cleanSql.includes('EMAIL_VERIFY') ? 'EMAIL_VERIFY' : null;
        const found = Array.from(this._simulatedTables.verification_tokens.values()).find(
          (t) => t.identifier === identifier && t.token === token && (!typeFilter || t.type === typeFilter)
        );
        return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
      }

      // 3. DELETE token (by id, or invalidate-all by identifier+type)
      if (cleanSql.startsWith('DELETE')) {
        if (cleanSql.includes('identifier = $1')) {
          let n = 0;
          for (const [id, t] of this._simulatedTables.verification_tokens) {
            if (t.identifier === String(params[0] || '').toLowerCase()
              && (!params[1] || t.type === params[1])) {
              this._simulatedTables.verification_tokens.delete(id); n++;
            }
          }
          return { rows: [], rowCount: n };
        }
        const id = params[0];
        this._simulatedTables.verification_tokens.delete(id);
        return { rows: [], rowCount: 1 };
      }
    }

    // ── SESSIONS TABLE ──
    if (cleanSql.includes('identity.sessions')) {
      // 1. INSERT session
      if (cleanSql.startsWith('INSERT INTO identity.sessions')) {
        const userId = params[0];
        const tokenHash = params[1];
        const userAgent = params[2];
        const ipAddress = params[3];
        const id = crypto.randomUUID();
        const record = {
          id,
          user_id: userId,
          token_hash: tokenHash,
          user_agent: userAgent,
          ip_address: ipAddress,
          revoked_at: null,
          created_at: new Date(),
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        };
        this._simulatedTables.sessions.set(tokenHash, record);
        return { rows: [record], rowCount: 1 };
      }

      // 2. SELECT session by token_hash or refresh_token_hash
      if (cleanSql.startsWith('SELECT') && (cleanSql.includes('token_hash = $1') || cleanSql.includes('refresh_token_hash = $1'))) {
        const tokenHash = params[0];
        const session = this._simulatedTables.sessions.get(tokenHash);
        // Revoked sessions MUST be returned: validateAndRotateSession
        // relies on seeing revoked_at for reuse detection (as real PG
        // does). Hiding them made reuse undetectable in simulation.
        if (session) {
          const user = this._simulatedTables.users.get(session.user_id) || {
            id: session.user_id,
            email: 'user@cogether.tech',
            role: 'USER'
          };
          return {
            rows: [{
              id: session.id,
              session_id: session.id,
              user_id: session.user_id,
              email: user.email,
              role: user.role,
              refresh_token_hash: session.token_hash,
              token_hash: session.token_hash,
              revoked_at: session.revoked_at,
              expires_at: session.expires_at
            }],
            rowCount: 1
          };
        }
        return { rows: [], rowCount: 0 };
      }

      // 3. UPDATE session (revoke by token hash, session id, or user)
      if (cleanSql.startsWith('UPDATE identity.sessions')) {
        const identifier = params[0];
        const rows = [];
        for (const session of this._simulatedTables.sessions.values()) {
          const matches = cleanSql.includes('WHERE user_id = $1')
            ? session.user_id === identifier
            : (session.id === identifier || session.token_hash === identifier);
          if (!matches) continue;
          if (cleanSql.includes('revoked_at IS NULL') && session.revoked_at) continue;
          if (cleanSql.includes('user_id = $2') && session.user_id !== params[1]) continue;
          session.revoked_at = new Date();
          rows.push({ id: session.id });
        }
        return { rows, rowCount: rows.length };
      }
      if (cleanSql.startsWith('SELECT') && cleanSql.includes('WHERE user_id = $1')) {
        const rows = Array.from(this._simulatedTables.sessions.values())
          .filter((x) => x.user_id === params[0] && !x.revoked_at && new Date(x.expires_at) > new Date());
        return { rows, rowCount: rows.length };
      }
    }

    // ── MFA TABLES ──
    if (cleanSql.includes('identity.user_mfa_recovery_codes')) {
      const codes = this._simulatedTables.user_mfa_recovery_codes;
      if (cleanSql.startsWith('INSERT')) {
        const record = { id: crypto.randomUUID(), user_id: params[0], code_hash: params[1], consumed_at: null, created_at: new Date() };
        codes.set(record.id, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const rows = Array.from(codes.values())
          .filter((c) => c.user_id === params[0] && !c.consumed_at);
        return { rows, rowCount: rows.length };
      }
      if (cleanSql.startsWith('UPDATE')) {
        const row = codes.get(params[0]);
        if (row && !row.consumed_at) {
          row.consumed_at = new Date();
          return { rows: [{ id: row.id }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      }
      if (cleanSql.startsWith('DELETE')) {
        let n = 0;
        for (const [id, c] of codes) if (c.user_id === params[0]) { codes.delete(id); n++; }
        return { rows: [], rowCount: n };
      }
    }
    if (cleanSql.includes('identity.user_mfa')) {
      const mfa = this._simulatedTables.user_mfa;
      if (cleanSql.startsWith('INSERT')) {
        const record = {
          user_id: params[0], encrypted_secret: params[1], iv: params[2],
          auth_tag: params[3], confirmed_at: null, last_used_timestep: 0
        };
        mfa.set(params[0], record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const row = mfa.get(params[0]);
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (cleanSql.startsWith('UPDATE')) {
        const userId = params[params.length - 1];
        const row = mfa.get(userId);
        if (row) {
          if (cleanSql.includes('confirmed_at = NOW()')) row.confirmed_at = new Date();
          const tsMatch = cleanSql.match(/last_used_timestep = \$(\d+)/);
          if (tsMatch) row.last_used_timestep = params[Number(tsMatch[1]) - 1];
          return { rows: [row], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      }
      if (cleanSql.startsWith('DELETE')) {
        mfa.delete(params[0]);
        return { rows: [], rowCount: 1 };
      }
    }
    if (cleanSql.includes('identity.identities')) {
      const ids = this._simulatedTables.identities;
      if (cleanSql.startsWith('INSERT')) {
        const cols = (cleanSql.match(/\(([^)]+)\)\s*VALUES/i)?.[1] || '')
          .split(',').map((c) => c.trim());
        const byCol = {};
        // Literal provider ('google'/'email'/'password') consumes no param.
        let pi = 0;
        const litProvider = (cleanSql.match(/VALUES\s*\([^,]*,\s*'([a-z]+)'/i) || [])[1];
        for (const col of cols) {
          if (col === 'provider' && litProvider) { byCol[col] = litProvider; continue; }
          if (['created_at', 'updated_at'].includes(col)) continue;
          byCol[col] = params[pi++];
        }
        const key = `${byCol.provider}:${byCol.provider_subject}`;
        if (!ids.has(key)) ids.set(key, { ...byCol });
        return { rows: [ids.get(key)], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const provider = (cleanSql.match(/provider = '([a-z]+)'/i) || [])[1];
        const row = Array.from(ids.values()).find(
          (r) => r.provider_subject === params[0] && (!provider || r.provider === provider)
        );
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
    }

    // ── GUEST SESSIONS TABLE ──
    // Without this, simulation mode minted guest tokens that
    // validateGuestSession could never find, so every authenticated guest
    // request failed 401 in local dev. Simulation is already fatal in
    // staging/production (see query()), so this cannot weaken real auth.
    if (cleanSql.includes('identity.guest_sessions')) {
      if (cleanSql.startsWith('INSERT')) {
        const record = {
          id: crypto.randomUUID(),
          guest_id: params[0],
          display_name: params[1],
          expires_at: params[2],
          created_at: new Date()
        };
        this._simulatedTables.guest_sessions.set(record.guest_id, record);
        return { rows: [record], rowCount: 1 };
      }
      if (cleanSql.startsWith('SELECT')) {
        const record = this._simulatedTables.guest_sessions.get(params[0]);
        return { rows: record ? [record] : [], rowCount: record ? 1 : 0 };
      }
      if (cleanSql.startsWith('DELETE')) {
        const existed = this._simulatedTables.guest_sessions.delete(params[0]);
        return { rows: [], rowCount: existed ? 1 : 0 };
      }
    }

    return { rows: [], rowCount: 0 };
  }

  async checkHealth() {
    const config = getConfig();
    if (this.isSimulated || !this.pool) {
      if (config.env === 'production' || process.env.NODE_ENV === 'production') {
        return {
          connected: false,
          mode: 'simulated_dev',
          latencyMs: 0,
          error: 'FATAL: Simulated database mode is prohibited in production environment.'
        };
      }
      return {
        connected: true,
        mode: 'simulated_dev',
        latencyMs: 0,
        error: null
      };
    }

    const start = Date.now();
    try {
      await this.pool.query('SELECT 1 AS health_check');
      this.isConnected = true;
      return {
        connected: true,
        mode: 'postgresql',
        latencyMs: Date.now() - start,
        error: null
      };
    } catch (err) {
      this.isConnected = false;
      return {
        connected: false,
        mode: 'postgresql',
        latencyMs: Date.now() - start,
        error: err.message
      };
    }
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.isConnected = false;
    }
  }
}

const db = new DatabaseClient();

module.exports = {
  DatabaseClient,
  db
};
