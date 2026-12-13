import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './App.css';
import App from './App.jsx';
import { STORAGE_KEYS, storage } from './utils';

if (Capacitor.getPlatform() === 'android') document.documentElement.dataset.android = 'true';

// Apply persisted text scale early to avoid layout jumps
try {
  const settings = storage.get(STORAGE_KEYS.SETTINGS) || {};
  const scale = typeof settings.textScale === 'number' ? settings.textScale : 1;
  document.documentElement.style.setProperty('--font-scale', String(scale));
} catch {
  // ignore settings read errors
}

// VisualViewport also tracks keyboards that overlay rather than resize the WebView.
const viewport = window.visualViewport;
let focusTimer;
function fitEditor() {
  const root = document.documentElement;
  const height = viewport?.height ?? window.innerHeight;
  const top = viewport?.offsetTop ?? 0;
  const field = document.activeElement;
  const editing = field?.matches('textarea, input:not([type=checkbox],[type=radio]), [contenteditable=true]');
  root.style.setProperty('--visible-height', height + 'px');
  root.style.setProperty('--visible-top', top + 'px');
  root.style.setProperty('--keyboard-space', (editing ? Math.max(0, window.innerHeight - height - top) : 0) + 'px');
  root.toggleAttribute('data-editing', Boolean(editing));
  clearTimeout(focusTimer);
  if (editing) focusTimer = setTimeout(() => {
    if (document.activeElement !== field) return;
    const bounds = field.getBoundingClientRect();
    if (bounds.bottom > top + height - 20 || bounds.top < top + 12)
      field.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }, 140);
}
viewport?.addEventListener('resize', fitEditor);
window.addEventListener('resize', fitEditor);
document.addEventListener('focusin', fitEditor);
document.addEventListener('focusout', () => requestAnimationFrame(fitEditor));
fitEditor();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ('serviceWorker' in navigator && ['https:', 'http:'].includes(location.protocol) && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((error) => {
      console.warn('Offline support could not start', error);
    });
  });
}
