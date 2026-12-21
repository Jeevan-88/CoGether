/**
 * Profile & Preferences Service
 * Enforces case-insensitive username uniqueness, profile updates, first/last name,
 * structured SVG avatar configuration (avatar_config), and preferences.
 */

const { db } = require('../../packages/database');

// Handles that impersonate the platform/staff or collide with routes.
// Checked on the normalized (lowercase) handle; also blocks suffixed
// variants like admin_1 / cogether_official via prefix rules below.
const RESERVED_USERNAMES = new Set([
  'admin','administrator','support','help','cogether','cogether_official','official',
  'root','system','moderator','mod','staff','team','security','abuse','postmaster',
  'webmaster','api','www','app','login','signup','register','guest','anonymous',
  'null','undefined','me','profile','settings','dashboard','billing','keypass',
  'coplay','cowatch','coshop','costudy','owner','founder','ceo','verified'
]);

function isReservedUsername(normalized) {
  if (!normalized) return false;
  if (RESERVED_USERNAMES.has(normalized)) return true;
  return /^(admin|cogether|support|official|moderator|system)[_-]/.test(normalized)
    || /[_-](admin|official|support)$/.test(normalized);
}

/** Avatar URLs: https or same-origin /uploads only; no javascript:/data: SVG. */
function sanitizeAvatarUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const url = raw.trim();
  if (!url || url.length > 2048) return null;
  if (/^\/uploads\/[A-Za-z0-9._\/-]+$/.test(url) && !url.includes('..')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (/\.svg($|\?)/i.test(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Display text: strip control chars; markup is encoded at render (React). */
function sanitizeDisplayText(raw, maxLen) {
  if (raw === null || raw === undefined) return null;
  const clean = String(raw).replace(/[\u0000-\u001f\u007f]/g, '').trim().substring(0, maxLen);
  return clean || null;
}

class ProfileService {
  normalizeUsername(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw.trim().toLowerCase();
  }

  validateUsername(username) {
    if (!username || typeof username !== 'string') {
      return { valid: false, error: 'USERNAME_REQUIRED', message: 'Username is required' };
    }
    const clean = username.trim().replace(/^@+/, '');
    if (clean.length < 3) {
      return { valid: false, error: 'USERNAME_TOO_SHORT', message: 'Username must be at least 3 characters' };
    }
    if (clean.length > 30) {
      return { valid: false, error: 'USERNAME_TOO_LONG', message: 'Username cannot exceed 30 characters' };
    }
    if (!/^[a-zA-Z0-9_]+$/.test(clean)) {
      return { valid: false, error: 'USERNAME_INVALID_CHARS', message: 'Username may only contain letters, numbers, and underscores' };
    }
    if (isReservedUsername(clean.toLowerCase())) {
      return { valid: false, error: 'USERNAME_RESERVED', message: 'That handle is reserved. Please choose another.' };
    }
    return { valid: true, cleanUsername: clean, normalized: clean.toLowerCase() };
  }

  sanitizeAvatarConfig(rawConfig) {
    if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
      return null;
    }
    const clean = {};
    const safeIdRegex = /^[a-zA-Z0-9_\-\.]+$/;
    const stringFields = [
      'headId',
      'skinToneId',
      'eyesId',
      'hairId',
      'hairColorId',
      'clothingId',
      'clothingColorId',
      'eyewearId',
      'backgroundId'
    ];
    for (const key of stringFields) {
      if (typeof rawConfig[key] === 'string') {
        const val = rawConfig[key].trim().replace(/[<>'"\/;&]/g, '');
        if (val.length > 0 && val.length <= 80 && safeIdRegex.test(val)) {
          clean[key] = val;
        }
      }
    }
    if (Array.isArray(rawConfig.accessoryIds)) {
      clean.accessoryIds = rawConfig.accessoryIds
        .map((id) => (typeof id === 'string' ? id.trim().replace(/[<>'"\/;&]/g, '') : ''))
        .filter((id) => id.length > 0 && id.length <= 80 && safeIdRegex.test(id))
        .slice(0, 10);
    } else {
      clean.accessoryIds = [];
    }
    const rawEffects = Array.isArray(rawConfig.effectsIds)
      ? rawConfig.effectsIds
      : (typeof rawConfig.effectId === 'string' && rawConfig.effectId ? [rawConfig.effectId] : []);
    clean.effectsIds = rawEffects
      .map((id) => (typeof id === 'string' ? id.trim().replace(/[<>'"\/;&]/g, '') : ''))
      .filter((id) => id.length > 0 && id.length <= 80 && safeIdRegex.test(id))
      .slice(0, 10);

    return Object.keys(clean).length > 0 ? clean : null;
  }

  sanitizeSignature(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.strokes)) return null;
    const strokes = [];
    let total = 0;
    for (const stroke of raw.strokes.slice(0, 60)) {
      if (!Array.isArray(stroke)) continue;
      const pts = [];
      for (const pt of stroke.slice(0, 400)) {
        if (!pt || typeof pt !== 'object') continue;
        const x = Number(pt.x), y = Number(pt.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        pts.push({ x: Math.round(Math.max(0, Math.min(1, x)) * 10000) / 10000, y: Math.round(Math.max(0, Math.min(1, y)) * 10000) / 10000 });
        if (++total > 4000) break;
      }
      if (pts.length) strokes.push(pts);
      if (total > 4000) break;
    }
    return strokes.length ? { strokes, v: 1 } : null;
  }

  async getProfile(userId, client = db) {
    return this.getProfileByUserId(userId, client);
  }

  formatProfileRow(row) {
    if (!row) return null;
    return {
      ...row,
      firstName: row.first_name || null,
      lastName: row.last_name || null,
      displayName: row.display_name,
      avatarUrl: row.avatar_url || null,
      avatarConfig: row.avatar_config || null,
      signature: row.signature || null
    };
  }

  async isUsernameAvailable(rawUsername, excludeUserId = null, client = db) {
    const normalized = this.normalizeUsername(String(rawUsername || '').replace(/^@+/, ''));
    if (!normalized) return false;

    let query = 'SELECT user_id FROM identity.profiles WHERE username_normalized = $1';
    const params = [normalized];

    if (excludeUserId) {
      query += ' AND user_id != $2';
      params.push(excludeUserId);
    }

    const res = await client.query(query, params);
    return res.rows.length === 0;
  }

  async generateUniqueUsername(preferredHandle, client = db) {
    let base = this.normalizeUsername(preferredHandle).replace(/[^a-z0-9_]/g, '');
    if (!base || base.length < 3) base = 'member';
    if (base.length > 20) base = base.substring(0, 20);

    let candidate = base;
    let counter = 1;

    while (!(await this.isUsernameAvailable(candidate, null, client))) {
      counter++;
      candidate = `${base}_${counter}`;
      if (candidate.length > 30) {
        candidate = `u_${Date.now().toString(36)}`;
      }
    }

    return candidate;
  }

  async generateUsernameSuggestions(rawBase, excludeUserId = null, count = 3, client = db) {
    let base = this.normalizeUsername(String(rawBase || '').replace(/^@+/, '')).replace(/[^a-z0-9_]/g, '');
    if (!base || base.length < 3) base = 'cogether';
    if (base.length > 18) base = base.substring(0, 18);

    const suffixes = ['_flow', '_hq', '_co', '_01', '_77', '_live', '_studio', '_x'];
    const suggestions = [];

    for (const suffix of suffixes) {
      if (suggestions.length >= count) break;
      const candidate = `${base}${suffix}`.substring(0, 30);
      const available = await this.isUsernameAvailable(candidate, excludeUserId, client);
      if (available) {
        suggestions.push(candidate);
      }
    }

    let n = 2;
    while (suggestions.length < count && n < 50) {
      const candidate = `${base}_${n}`;
      if (!suggestions.includes(candidate)) {
        const available = await this.isUsernameAvailable(candidate, excludeUserId, client);
        if (available) suggestions.push(candidate);
      }
      n++;
    }

    return suggestions;
  }

  async createProfile(
    userId,
    { username, displayName, firstName = null, lastName = null, avatarUrl = null, avatarConfig = null, bio = null },
    client = db
  ) {
    const valid = this.validateUsername(username);
    if (!valid.valid) {
      throw new Error(valid.error);
    }

    const available = await this.isUsernameAvailable(valid.normalized, null, client);
    if (!available) {
      throw new Error('USERNAME_ALREADY_TAKEN');
    }

    const cleanFirst = sanitizeDisplayText(firstName, 60);
    const cleanLast = sanitizeDisplayText(lastName, 60);
    const combinedName = [cleanFirst, cleanLast].filter(Boolean).join(' ').trim();
    const cleanDisplay = sanitizeDisplayText(displayName || combinedName, 100) || valid.cleanUsername;
    const cleanAvatarConfig = this.sanitizeAvatarConfig(avatarConfig);

    const res = await client.query(
      `INSERT INTO identity.profiles 
       (user_id, username, username_normalized, display_name, first_name, last_name, avatar_url, avatar_config, bio, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
       RETURNING user_id, username, display_name, first_name, last_name, avatar_url, avatar_config, bio, signature, created_at, updated_at`,
      [
        userId,
        valid.cleanUsername,
        valid.normalized,
        cleanDisplay,
        cleanFirst,
        cleanLast,
        sanitizeAvatarUrl(avatarUrl),
        cleanAvatarConfig ? JSON.stringify(cleanAvatarConfig) : null,
        sanitizeDisplayText(bio, 500)
      ]
    ).catch((err) => {
      // Uniqueness race: two concurrent signups, DB unique constraint is
      // the arbiter (username_normalized UNIQUE, migration 007).
      if (err && err.code === '23505') throw new Error('USERNAME_ALREADY_TAKEN');
      throw err;
    });

    return this.formatProfileRow(res.rows[0]);
  }

  async getProfileByUserId(userId, client = db) {
    const res = await client.query(
      `SELECT user_id, username, display_name, first_name, last_name, avatar_url, avatar_config, bio, signature, created_at, updated_at 
       FROM identity.profiles 
       WHERE user_id = $1`,
      [userId]
    );
    return this.formatProfileRow(res.rows[0]);
  }

  async getProfileByUsername(username, client = db) {
    const normalized = this.normalizeUsername(username);
    const res = await client.query(
      `SELECT user_id, username, display_name, first_name, last_name, avatar_url, avatar_config, bio, signature, created_at, updated_at 
       FROM identity.profiles 
       WHERE username_normalized = $1`,
      [normalized]
    );
    return this.formatProfileRow(res.rows[0]);
  }

  async updateProfile(userId, updates = {}, client = db) {
    const current = await this.getProfileByUserId(userId, client);
    if (!current) {
      throw new Error('PROFILE_NOT_FOUND');
    }

    let newUsername = current.username;
    let newNormalized = current.username.toLowerCase();

    if (updates.username !== undefined && String(updates.username).trim().replace(/^@+/, '').toLowerCase() !== current.username.toLowerCase()) {
      // Signup creates the profile with an auto-generated placeholder handle.
      // The username the person picks during onboarding (Step 4) is applied
      // once, at identity confirm (completeOnboarding), while onboarding is
      // still incomplete. After onboarding the handle is permanent.
      let onboardingIncomplete = false;
      if (updates.completeOnboarding === true) {
        try {
          const state = await client.query(
            'SELECT onboarding_completed FROM identity.users WHERE id = $1',
            [userId]
          );
          onboardingIncomplete = state.rows.length > 0 && state.rows[0].onboarding_completed !== true;
        } catch {
          onboardingIncomplete = false;
        }
      }
      if (!onboardingIncomplete) {
        throw new Error('USERNAME_IMMUTABLE');
      }
      const valid = this.validateUsername(updates.username);
      if (!valid.valid) {
        throw new Error(valid.error);
      }
      const available = await this.isUsernameAvailable(valid.normalized, userId, client);
      if (!available) {
        throw new Error('USERNAME_ALREADY_TAKEN');
      }
      newUsername = valid.cleanUsername;
      newNormalized = valid.normalized;
    }

    const firstName = updates.firstName !== undefined
      ? sanitizeDisplayText(updates.firstName, 60)
      : current.first_name;

    const lastName = updates.lastName !== undefined
      ? sanitizeDisplayText(updates.lastName, 60)
      : current.last_name;

    const combinedName = [firstName, lastName].filter(Boolean).join(' ').trim();

    let displayName = current.display_name;
    if (updates.displayName !== undefined && String(updates.displayName).trim().length > 0) {
      displayName = sanitizeDisplayText(updates.displayName, 100) || current.display_name;
    } else if ((updates.firstName !== undefined || updates.lastName !== undefined) && combinedName) {
      displayName = combinedName.substring(0, 100);
    }

    const avatarUrl = updates.avatarUrl !== undefined
      ? sanitizeAvatarUrl(updates.avatarUrl)
      : current.avatar_url;

    const avatarConfig = updates.avatarConfig !== undefined
      ? this.sanitizeAvatarConfig(updates.avatarConfig)
      : current.avatar_config;

    const signature = updates.signature !== undefined
      ? this.sanitizeSignature(updates.signature)
      : (current.signature || null);

    const bio = updates.bio !== undefined
      ? sanitizeDisplayText(updates.bio, 500)
      : current.bio;

    const res = await client.query(
      `UPDATE identity.profiles 
       SET username = $1,
           username_normalized = $2,
           display_name = $3,
           first_name = $4,
           last_name = $5,
           avatar_url = $6,
           avatar_config = $7,
           bio = $8,
           signature = $9,
           updated_at = NOW()
       WHERE user_id = $10
       RETURNING user_id, username, display_name, first_name, last_name, avatar_url, avatar_config, bio, signature, created_at, updated_at`,
      [
        newUsername,
        newNormalized,
        displayName,
        firstName,
        lastName,
        avatarUrl,
        avatarConfig ? JSON.stringify(avatarConfig) : null,
        bio,
        signature ? JSON.stringify(signature) : null,
        userId
      ]
    ).catch((err) => {
      if (err && err.code === '23505') throw new Error('USERNAME_ALREADY_TAKEN');
      throw err;
    });

    // Keep identity.users.display_name synchronized
    await client.query(
      `UPDATE identity.users SET display_name = $1, updated_at = NOW() WHERE id = $2`,
      [displayName, userId]
    ).catch(() => {});

    return this.formatProfileRow(res.rows[0]);
  }

  async createPreferences(userId, { primaryInterest = 'all', interests = [], timezone = 'UTC', language = 'en' } = {}, client = db) {
    const res = await client.query(
      `INSERT INTO identity.preferences 
       (user_id, primary_interest, interests, timezone, language, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE 
       SET primary_interest = EXCLUDED.primary_interest,
           interests = EXCLUDED.interests,
           timezone = EXCLUDED.timezone,
           language = EXCLUDED.language,
           updated_at = NOW()
       RETURNING user_id, primary_interest, interests, timezone, language, created_at, updated_at`,
      [userId, primaryInterest, interests, timezone, language]
    );
    return res.rows[0];
  }

  async getPreferences(userId, client = db) {
    const res = await client.query(
      `SELECT user_id, primary_interest, interests, timezone, language, created_at, updated_at 
       FROM identity.preferences 
       WHERE user_id = $1`,
      [userId]
    );
    return res.rows[0] || null;
  }

  async updatePreferences(userId, updates = {}, client = db) {
    const current = (await this.getPreferences(userId, client)) || {
      primary_interest: 'all',
      interests: [],
      timezone: 'UTC',
      language: 'en'
    };

    const primaryInterest = updates.primaryInterest !== undefined
      ? String(updates.primaryInterest).substring(0, 100)
      : current.primary_interest;

    const interests = Array.isArray(updates.interests) ? updates.interests : current.interests;
    const timezone = updates.timezone !== undefined ? String(updates.timezone).substring(0, 100) : current.timezone;
    const language = updates.language !== undefined ? String(updates.language).substring(0, 20) : current.language;

    const res = await client.query(
      `INSERT INTO identity.preferences 
       (user_id, primary_interest, interests, timezone, language, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE 
       SET primary_interest = EXCLUDED.primary_interest,
           interests = EXCLUDED.interests,
           timezone = EXCLUDED.timezone,
           language = EXCLUDED.language,
           updated_at = NOW()
       RETURNING user_id, primary_interest, interests, timezone, language, created_at, updated_at`,
      [userId, primaryInterest, interests, timezone, language]
    );

    return res.rows[0];
  }
}

const profileService = new ProfileService();

module.exports = {
  profileService,
  ProfileService,
  RESERVED_USERNAMES,
  isReservedUsername,
  sanitizeAvatarUrl,
  sanitizeDisplayText
};
