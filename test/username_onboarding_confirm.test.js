/**
 * Regression: USERNAME_IMMUTABLE trapped identity confirm.
 * Signup creates a placeholder handle; the username picked during
 * onboarding must apply once at confirm, then stay permanent.
 */
process.env.NODE_ENV = 'test';
const assert = require('assert');
const { profileService } = require('../services/identity/profileService');

function fakeClient({ onboardingCompleted }) {
  const profile = {
    user_id: 'user-1', username: 'placeholder_1', display_name: 'Placeholder',
    first_name: null, last_name: null, avatar_url: null, avatar_config: null,
    bio: null, signature: null
  };
  return {
    profile,
    async query(sql, params = []) {
      if (sql.includes('FROM identity.profiles') && sql.includes('WHERE user_id')) {
        return { rows: [{ ...profile }] };
      }
      if (sql.includes('onboarding_completed FROM identity.users')) {
        return { rows: [{ onboarding_completed: onboardingCompleted }] };
      }
      if (sql.includes('username_normalized = $1')) {
        return { rows: [] }; // available
      }
      if (sql.startsWith('UPDATE identity.profiles') || sql.includes('UPDATE identity.profiles')) {
        profile.username = params[0];
        profile.display_name = params[2];
        profile.first_name = params[3];
        profile.last_name = params[4];
        return { rows: [{ ...profile }] };
      }
      return { rows: [] };
    }
  };
}

(async () => {
  // Onboarding confirm: chosen username replaces the placeholder.
  const during = fakeClient({ onboardingCompleted: false });
  const saved = await profileService.updateProfile('user-1', {
    firstName: 'Jeevan', lastName: 'Avula', displayName: 'Jeevan Avula',
    username: 'jerbsn_flow', completeOnboarding: true
  }, during);
  assert.strictEqual(saved.username, 'jerbsn_flow');
  console.log('ok - onboarding confirm applies chosen username');

  // After onboarding: username is permanent again.
  const after = fakeClient({ onboardingCompleted: true });
  await assert.rejects(
    profileService.updateProfile('user-1', { username: 'new_handle', completeOnboarding: true }, after),
    /USERNAME_IMMUTABLE/
  );
  console.log('ok - username permanent after onboarding');

  // No onboarding flag: permanent too.
  const plain = fakeClient({ onboardingCompleted: false });
  await assert.rejects(
    profileService.updateProfile('user-1', { username: 'new_handle' }, plain),
    /USERNAME_IMMUTABLE/
  );
  console.log('ok - username change without onboarding rejected');

  // Same username (case/@ differences) always confirms fine.
  const same = fakeClient({ onboardingCompleted: true });
  const kept = await profileService.updateProfile('user-1', {
    username: '@Placeholder_1', completeOnboarding: true
  }, same);
  assert.strictEqual(kept.username, 'placeholder_1');
  console.log('ok - same username confirms');

  console.log('username_onboarding_confirm: 4/4 PASS');
})().catch((err) => { console.error(err); process.exit(1); });
