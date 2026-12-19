const assert = require('assert');
const { profileService } = require('../services/identity/profileService');
const sig = profileService.sanitizeSignature({ strokes: [[{x:0.1,y:0.2},{x:2,y:-1}], 'bad', [{x:'a',y:1}]] });
assert.deepStrictEqual(sig, { strokes: [[{x:0.1,y:0.2},{x:1,y:0}]], v: 1 });
assert.strictEqual(profileService.sanitizeSignature(null), null);
assert.strictEqual(profileService.sanitizeSignature({ strokes: [] }), null);
console.log('profile_card_signature: PASS');
