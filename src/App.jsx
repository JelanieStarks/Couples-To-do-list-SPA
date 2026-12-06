import { lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DbzHeartLoginGate } from './components/auth/DbzHeartLoginGate';

const Planner = lazy(() => import('./Planner'));
const AssistantConsent = lazy(() => import('./components/auth/AssistantConsent')
  .then(module => ({ default: module.AssistantConsent })));

function AppContent() {
  const { isAuthenticated, isLoading, reauthRequired } = useAuth();
  const params = new URLSearchParams(location.search);
  const authorizationId = params.get('authorization_id');
  const workspace = authorizationId
    ? <AssistantConsent id={authorizationId} />
    : <Planner compact={params.get('view') === 'today'} />;

  if (!isLoading && isAuthenticated && !reauthRequired) {
    return <Suspense fallback={<p role="status" className="p-6">Opening Couples2Do…</p>}>
      {workspace}
    </Suspense>;
  }

  return <main className="mx-auto w-full max-w-5xl px-4 py-8">
    {isLoading
      ? <p role="status">Opening Couples2Do…</p>
      : <DbzHeartLoginGate />}
  </main>;
}

export default function App() {
  return <AuthProvider><AppContent /></AuthProvider>;
}
