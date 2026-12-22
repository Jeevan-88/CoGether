import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { initSecurityGuard } from './core/securityGuard.js';
import SeoManager from './seo/SeoManager.jsx';

// Initialize anti-theft & inspection protection
initSecurityGuard();

// PWA: register the app-shell service worker (production only, so dev
// and preview servers never serve a stale shell).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SeoManager />
    <App />
  </React.StrictMode>
);
