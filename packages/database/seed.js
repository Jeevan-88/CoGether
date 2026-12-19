/**
 * CoGether Database Seeder
 * Populates initial Admin & Demo User records using OWASP Argon2id hashing.
 *
 * Passwords must be supplied via SEED_ADMIN_PASSWORD / SEED_USER_PASSWORD.
 * There are no built-in default credentials: seeding refuses to run without
 * them, refuses production/staging unless ALLOW_PRODUCTION_SEED=true is set
 * explicitly, never prints passwords, and never resets an existing
 * account's password on re-run.
 */

const { db } = require('./client');
const { hashPassword } = require('../auth/passwords');
const { logger } = require('../observability');

async function seedDatabase(env = process.env) {
  const nodeEnv = (env.NODE_ENV || 'development').toLowerCase();
  if ((nodeEnv === 'production' || nodeEnv === 'staging') && env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error(
      'Refusing to seed in production/staging. Set ALLOW_PRODUCTION_SEED=true only for a deliberate, one-off bootstrap.'
    );
  }
  const adminPassword = env.SEED_ADMIN_PASSWORD;
  const userPassword = env.SEED_USER_PASSWORD;
  if (!adminPassword || adminPassword.length < 12 || !userPassword || userPassword.length < 12) {
    throw new Error(
      'SEED_ADMIN_PASSWORD and SEED_USER_PASSWORD (each at least 12 characters) are required; no default seed credentials exist.'
    );
  }

  logger.info('Starting database seeding...');

  try {
    const adminPasswordHash = await hashPassword(adminPassword);
    const userPasswordHash = await hashPassword(userPassword);

    // ON CONFLICT DO NOTHING: re-running the seeder must never reset an
    // existing account's password or role.
    const adminRes = await db.query(
      `INSERT INTO identity.users (email, name, display_name, password_hash, is_verified, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, role`,
      ['admin@cogether.tech', 'CoGether Admin', 'CoGether Admin', adminPasswordHash, true, 'ADMIN']
    );

    const userRes = await db.query(
      `INSERT INTO identity.users (email, name, display_name, password_hash, is_verified, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, role`,
      ['user@cogether.tech', 'Alex Morgan', 'Alex Morgan', userPasswordHash, true, 'USER']
    );

    logger.info('Database seeding completed successfully', {
      adminCreated: adminRes.rowCount > 0,
      demoUserCreated: userRes.rowCount > 0
    });
    console.log(
      `Seeded accounts (existing accounts left untouched): admin ${adminRes.rowCount > 0 ? 'created' : 'already existed'}, ` +
      `demo user ${userRes.rowCount > 0 ? 'created' : 'already existed'}. Passwords are not printed.`
    );
  } catch (err) {
    logger.error('Database seeding failed', { error: err.message });
    throw err;
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seeding error:', err.message);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
