import React, { useEffect, useState } from 'react';
import { X, Settings, Undo2, PenLine, Check, Trash2, LogOut, ArrowLeft, BadgeCheck } from 'lucide-react';
import { useAuth } from '../../core/AuthContext.jsx';
import { DEFAULT_AVATAR_CONFIG } from './CogetherAvatarRenderer.jsx';
import CogetherAvatarStudio from './CogetherAvatarStudio.jsx';
import CogetherMemberCard from './CogetherMemberCard.jsx';
import './ProfileModal.css';
import './AuthModal.css';

const SIG_KEY = (id) => `cogether_signature_${id || 'member'}`;

export default function ProfileModal({ onClose }) {
  const { user, profile, preferences, entitlement, updateProfile, updatePreferences, logout, deleteAccount } = useAuth();
  const [face, setFace] = useState('front'); // front | back | avatar
  const [firstName, setFirstName] = useState(profile?.firstName || profile?.first_name || '');
  const [lastName, setLastName] = useState(profile?.lastName || profile?.last_name || '');
  const [displayName, setDisplayName] = useState(profile?.displayName || profile?.display_name || '');
  const username = profile?.username || 'member';
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarConfig, setAvatarConfig] = useState(profile?.avatarConfig || profile?.avatar_config || DEFAULT_AVATAR_CONFIG);
  const [primaryInterest, setPrimaryInterest] = useState(preferences?.primaryInterest || 'all');
  const [timezone, setTimezone] = useState(preferences?.timezone || 'UTC');
  const [strokes, setStrokes] = useState(() => {
    if (profile?.signature?.strokes) return profile.signature.strokes;
    try { return JSON.parse(localStorage.getItem(SIG_KEY(user?.id)) || '[]'); } catch { return []; }
  });
  const [signing, setSigning] = useState(false);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const verified = Boolean(user?.emailVerified || user?.isVerified || user?.status === 'active');

  useEffect(() => {
    if (profile?.signature?.strokes) setStrokes(profile.signature.strokes);
  }, [profile?.signature]);

  const persistSignature = async (next) => {
    setStrokes(next);
    try { localStorage.setItem(SIG_KEY(user?.id), JSON.stringify(next)); } catch {}
    const res = await updateProfile({ signature: next.length ? { strokes: next, v: 1 } : null });
    setStatus(res?.success ? 'Signature carved into your card.' : 'Signature saved on this device.');
  };

  const save = async (e) => {
    e?.preventDefault();
    setSaving(true); setStatus(null);
    const res = await updateProfile({
      firstName: firstName.trim(), lastName: lastName.trim(),
      displayName: displayName.trim() || [firstName, lastName].filter(Boolean).join(' '),
      bio, avatarConfig
    });
    if (!res?.success) { setSaving(false); setStatus(res?.message || 'Could not save. Try again.'); return; }
    await updatePreferences({ primaryInterest, timezone });
    setSaving(false); setStatus('Saved.'); setFace('front');
  };

  const remove = async () => {
    const password = window.prompt('Enter your password to permanently delete your account (leave blank if you sign in with Google):');
    const confirmation = password ? undefined : window.prompt('Type DELETE to confirm permanent account deletion:');
    if (!password && confirmation !== 'DELETE') return;
    const res = await deleteAccount(password || undefined, confirmation || undefined);
    if (res?.success) { onClose?.(); window.location.href = '/'; }
    else setStatus(res?.message || 'Failed to delete account');
  };

  return (
    <div className="profile-card-overlay" role="dialog" aria-modal="true" aria-label="Your CoGether member card" onClick={onClose}>
      <div className="profile-flip-scene" onClick={(e) => e.stopPropagation()}>
        <button className="profile-card-close" onClick={onClose} aria-label="Close profile"><X size={17} /></button>
        <div className={`profile-flip ${face !== 'front' ? 'is-flipped' : ''}`}>
          <div className="profile-face profile-face-front">
            <CogetherMemberCard
              mode="profile" hideActions
              user={{ ...user, emailVerified: verified }}
              profile={{ ...profile, firstName, lastName, displayName: displayName || profile?.displayName, username, avatarConfig }}
              avatarConfig={avatarConfig}
              onAvatarClick={() => setFace('avatar')}
              signatureStrokes={strokes}
              signatureEditable={signing}
              onSignatureChange={persistSignature}
            />
            <div className="profile-card-tools">
              <button type="button" data-testid="profile-settings-gear" aria-label="Edit profile" title="Edit profile" onClick={() => setFace('back')}><Settings size={17} /></button>
              <button type="button" aria-label={signing ? 'Done signing' : 'Sign your card'} title="Sign your card" onClick={() => setSigning(!signing)}>{signing ? <Check size={17} /> : <PenLine size={17} />}</button>
              {signing && strokes.length > 0 && (
                <button type="button" aria-label="Undo signature stroke" title="Undo" onClick={() => persistSignature(strokes.slice(0, -1))}><Undo2 size={17} /></button>
              )}
            </div>
            {status && <p className="profile-card-status">{status}</p>}
          </div>

          <div className="profile-face profile-face-back">
            {face === 'avatar' ? (
              <div className="profile-card-back profile-avatar-back">
                <button type="button" className="profile-back-btn" onClick={() => setFace('front')}><ArrowLeft size={15} /> Card</button>
                <CogetherAvatarStudio value={avatarConfig} onChange={setAvatarConfig} />
                <button type="button" className="profile-save-btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save avatar'}</button>
              </div>
            ) : (
              <form className="profile-card-back" onSubmit={save}>
                <div className="profile-back-head">
                  <button type="button" className="profile-back-btn" onClick={() => setFace('front')}><ArrowLeft size={15} /> Card</button>
                  <span>@{username} {verified && <BadgeCheck size={15} aria-label="Verified" />}</span>
                </div>
                <div className="profile-grid">
                  <label>First name<input value={firstName} onChange={(e) => setFirstName(e.target.value)} /></label>
                  <label>Last name<input value={lastName} onChange={(e) => setLastName(e.target.value)} /></label>
                  <label>Display name<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required /></label>
                  <label>Username<input value={`@${username}`} disabled readOnly title="Username cannot be changed" /></label>
                  <label className="profile-wide">Bio<textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} maxLength={500} /></label>
                  <label>Interest
                    <select value={primaryInterest} onChange={(e) => setPrimaryInterest(e.target.value)}>
                      <option value="all">All of CoGether</option><option value="coplay">CoPlay</option>
                      <option value="cowatch">CoWatch</option><option value="coshop">CoShop</option><option value="costudy">CoStudy</option>
                    </select>
                  </label>
                  <label>Timezone<input value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Calcutta" /></label>
                </div>
                {status && <p className="profile-card-status dark">{status}</p>}
                <button type="submit" className="profile-save-btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
                <div className="profile-back-actions">
                  <button type="button" onClick={async () => { await logout(); onClose?.(); }}><LogOut size={14} /> Sign out</button>
                  {!confirmDelete
                    ? <button type="button" className="danger" onClick={() => setConfirmDelete(true)}><Trash2 size={14} /> Delete account</button>
                    : <button type="button" className="danger" onClick={remove}><Trash2 size={14} /> Confirm deletion</button>}
                </div>
                <span className="profile-tier">{(entitlement?.tier || 'free').toUpperCase()} member</span>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
