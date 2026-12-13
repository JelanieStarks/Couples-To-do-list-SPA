import { lazy, Suspense, useEffect, useState } from 'react';
import { AuthProvider, SoloProvider, useAuth } from './contexts/AuthContext';
import { DbzHeartLoginGate } from './components/auth/DbzHeartLoginGate';

const Planner = lazy(() => import('./Planner'));
const AssistantConsent = lazy(() => import('./components/auth/AssistantConsent')
  .then(module => ({ default: module.AssistantConsent })));

function AppContent() {
  const { isAuthenticated, isLoading, offlineAvailable, openOfflineWorkspace, reauthRequired } = useAuth();
  const [phone, setPhone] = useState(() => window.matchMedia?.('(max-width: 767px)')?.matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.('(max-width: 767px)');
    const resize = () => setPhone(query.matches);
    query?.addEventListener?.('change', resize);
    return () => query?.removeEventListener?.('change', resize);
  }, []);
  const params = new URLSearchParams(location.search);
  const authorizationId = params.get('authorization_id');
  const [solo, setSolo] = useState(false);
  if (solo && !authorizationId) {
    return <SoloProvider close={() => setSolo(false)}>
      <Suspense fallback={<p role="status">Opening Solo…</p>}>
        <Planner compact={phone || params.get('view') === 'today'} />
      </Suspense>
    </SoloProvider>;
  }
  const workspace = authorizationId
    ? <AssistantConsent id={authorizationId} />
    : <Planner compact={phone || params.get('view') === 'today'} />;

  if (!isLoading && isAuthenticated && !reauthRequired) {
    return <Suspense fallback={<p role="status" className="p-6">Opening Couples2Do…</p>}>
      {workspace}
    </Suspense>;
  }

  return <main className="mx-auto w-full max-w-5xl px-4 py-8">
    {!authorizationId && <div className="text-center mb-6">
      {isLoading && offlineAvailable && <button className="neon-action-button mr-2" type="button"
        onClick={openOfflineWorkspace}>Open saved workspace</button>}
      <button type="button" className="neon-action-button" onClick={() => setSolo(true)}>Continue in Solo mode</button>
      <p className="mt-2 text-sm text-slate-300">No account needed. Solo work stays in this browser or app, separate from your household.</p>
    </div>}
    {isLoading
      ? <p role="status">Opening Couples2Do…</p>
      : <DbzHeartLoginGate />}
  </main>;
}

export default function App() {
  return <AuthProvider><AppContent /></AuthProvider>;
}
