import './instrument.js';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

try {
  const url = new URL(window.location.href);
  const refParam = url.searchParams.get('ref');
  if (refParam && refParam.trim()) {
    const cleanRef = refParam.trim().toUpperCase();
    localStorage.setItem('3arboon_ref_code', cleanRef);
    localStorage.setItem('3arboon_ref_exp', String(Date.now() + 30 * 24 * 60 * 60 * 1000));
    sessionStorage.setItem('3arboon_ref_code', cleanRef);
  }
} catch {}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
