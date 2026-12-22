import React, { useEffect, useState } from 'react';

const DISMISS_KEY = 'cogether-install-dismissed-at';
const DISMISS_DAYS = 7;

/**
 * Chrome/Android install prompt. The browser fires beforeinstallprompt only
 * when the PWA criteria are met; we surface it as an app-style bottom sheet
 * instead of letting it vanish. iOS Safari has no such event, so we show
 * Add-to-Home-Screen guidance there. Hidden when already installed.
 */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (standalone) return undefined;

    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (Date.now() - dismissedAt < DISMISS_DAYS * 864e5) return undefined;

    const ua = window.navigator.userAgent || '';
    const ios = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua);
    setIsIos(ios);

    let timer;
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferred(e);
      timer = setTimeout(() => setVisible(true), 2500);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    const onInstalled = () => { setVisible(false); setDeferred(null); };
    window.addEventListener('appinstalled', onInstalled);

    if (ios) timer = setTimeout(() => setVisible(true), 4000);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  };

  const install = async () => {
    if (!deferred) { dismiss(); return; }
    deferred.prompt();
    try { await deferred.userChoice; } catch { /* user dismissed native sheet */ }
    setDeferred(null);
    setVisible(false);
  };

  return (
    <div className="cogether-install-sheet" role="dialog" aria-label="Install CoGether app">
      <img src="/icons/icon-192.png" alt="" width="48" height="48" />
      <div className="cogether-install-copy">
        <strong>Install CoGether</strong>
        <span>{isIos
          ? 'Tap Share, then “Add to Home Screen” for the full app.'
          : 'Full-screen app — watch, play, shop & study together.'}</span>
      </div>
      {!isIos && (
        <button type="button" className="cogether-install-btn" onClick={install}>Install</button>
      )}
      <button type="button" className="cogether-install-close" onClick={dismiss} aria-label="Not now">✕</button>
    </div>
  );
}
