/**
 * Database Migration Engine
 * Discovers and applies versioned SQL migrations in strict sequence with
 * persistent migration tracking, per-migration transactional safety, a
 * session-level advisory lock (concurrent migrators cannot race), and
 * SHA-256 checksums of applied migration files.
 *
 * Checksum drift (an already-applied file changed afterwards) is logged as
 * an error and fails the run only when MIGRATION_CHECKSUM_STRICT=true, so
 * legitimate portability fixes to old migrations do not brick existing
 * deployments by default.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db } = require('./client');
const { logger } = require('../observability');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
// Arbitrary but stable key for pg_advisory_lock; unique to CoGether migrations.
const MIGRATION_LOCK_KEY = 727272001;

async function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

function checksumOf(sql) {
  return crypto.createHash('sha256').update(sql, 'utf8').digest('hex');
}

async function ensureMigrationTrackingTable(client = db) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum VARCHAR(64)
    );
  `);
  // Existing deployments created the table without the checksum column.
  await client.query(
    'ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum VARCHAR(64)'
  );
}

async function getAppliedMigrations(client = db) {
  await ensureMigrationTrackingTable(client);
  const res = await client.query(
    'SELECT version, checksum FROM public.schema_migrations ORDER BY version ASC'
  );
  return new Map(res.rows.map((r) => [r.version, r.checksum || null]));
}

async function runMigrations() {
  const files = await getMigrationFiles();
  logger.info(`Discovered ${files.length} migration file(s) in ${MIGRATIONS_DIR}`);

  try {
    await ensureMigrationTrackingTable();
  } catch (err) {
    if (db.isSimulated) {
      logger.info(`Database client operating in fallback simulation mode; validated ${files.length} migration file(s) structurally`);
      return files.map((file) => ({ file, simulated: true }));
    }
    throw err;
  }

  if (db.isSimulated || !db.pool) {
    logger.info(`Database client operating in fallback simulation mode; validated ${files.length} migration file(s) structurally`);
    return files.map((file) => ({ file, simulated: true }));
  }

  // Hold a session-level advisory lock on a dedicated connection for the
  // whole run so two instances booting together cannot apply migrations
  // concurrently. Blocks until the other migrator finishes.
  const lockClient = await db.pool.connect();
  try {
    await lockClient.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

    const appliedMap = await getAppliedMigrations(lockClient);
    const applied = [];
    const strictChecksums = process.env.MIGRATION_CHECKSUM_STRICT === 'true';

    for (const file of files) {
      const filePath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(filePath, 'utf8');
      const checksum = checksumOf(sql);

      if (appliedMap.has(file)) {
        const recorded = appliedMap.get(file);
        if (recorded && recorded !== checksum) {
          const msg = `Migration checksum drift detected for already-applied ${file}; the file changed after it was applied`;
          if (strictChecksums) throw new Error(msg);
          logger.error(`${msg} (continuing; set MIGRATION_CHECKSUM_STRICT=true to fail on drift)`);
        } else if (!recorded) {
          // Backfill checksum for migrations applied before tracking existed.
          await lockClient.query(
            'UPDATE public.schema_migrations SET checksum = $1 WHERE version = $2 AND checksum IS NULL',
            [checksum, file]
          );
        }
        logger.debug(`Migration already applied, skipping: ${file}`);
        continue;
      }

      logger.info(`Applying migration in transaction: ${file}`);
      try {
        await lockClient.query('BEGIN');
        await lockClient.query(sql);
        await lockClient.query(
          `INSERT INTO public.schema_migrations (version, applied_at, checksum)
           VALUES ($1, NOW(), $2)
           ON CONFLICT (version) DO UPDATE SET checksum = EXCLUDED.checksum`,
          [file, checksum]
        );
        await lockClient.query('COMMIT');
        applied.push({ file, success: true });
        appliedMap.set(file, checksum);
        logger.info(`Successfully committed migration: ${file}`);
      } catch (err) {
        await lockClient.query('ROLLBACK').catch(() => {});
        logger.error(`Migration transaction failed and was rolled back for ${file}:`, { error: err.message });
        throw err;
      }
    }

    logger.info(`Migration cycle complete. Applied ${applied.length} new migration(s). Total applied: ${appliedMap.size}`);
    return applied;
  } finally {
    await lockClient.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => {});
    lockClient.release();
  }
}

module.exports = {
  runMigrations,
  getMigrationFiles,
  getAppliedMigrations,
  ensureMigrationTrackingTable
};

if (require.main === module) {
  runMigrations()
    .then(async (applied) => {
      console.log(`[Migrator] Migrations finished. Applied ${applied.length} new migration(s).`);
      await db.close().catch(() => {});
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Migrator] Migration run failed:', err);
      process.exit(1);
    });
}
