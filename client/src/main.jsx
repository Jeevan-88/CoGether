import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { initSecurityGuard } from './core/securityGuard.js';
import SeoManager from './seo/SeoManager.jsx';

// Initialize anti-theft & inspection protection
initSecurityGuard();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SeoManager />
    <App />
  </React.StrictMode>
);
