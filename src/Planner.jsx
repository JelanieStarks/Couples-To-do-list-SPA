import { soloOffer } from './data/soloImport';
import { lazy, Suspense, useState } from 'react';
import { useAuth } from './contexts/AuthContext';
import { TaskProvider, useTask } from './contexts/TaskContext';
import { Layout } from './components/ui/Layout';
import { TaskForm } from './components/tasks/TaskForm';
import { RoutineBlock } from './components/tasks/RoutineBlock';
import { TodaysTasks } from './components/tasks/TodaysTasks';

const ShareTasks = lazy(() => import('./components/tasks/ShareTasks'));
const LifeMeetingPanel = lazy(() => import('./components/meetings/LifeMeetingPanel')
  .then(module => ({ default: module.LifeMeetingPanel })));
const TurboWeekTracker = lazy(() => import('./components/calendar/TurboWeekTracker')
  .then(module => ({ default: module.TurboWeekTracker })));

const sections = [
  { id: 'today', label: 'Today' },
  { id: 'meetings', label: 'Life Meetings' },
  { id: 'week', label: 'Week' },
];

function PlannerContent({ compact }) {
  const { user, logout } = useAuth();
  const solo = user?.id === 'device-solo';
  const { saveAndSync } = useTask();
  const [notice, setNotice] = useState('');
  const [sharing, setSharing] = useState(false);
  const [visitedSharing, setVisitedSharing] = useState(false);
  const [active, setActive] = useState('today');
  const [visited, setVisited] = useState({ today: true });

  function openSection(id) {
    setVisited(previous => ({ ...previous, [id]: true }));
    setActive(id);
  }

  const loading = <p role="status">Loading…</p>;
  const taskForm = <div className="max-w-3xl mx-auto"><TaskForm /></div>;
  const dailyTasks = <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
    {compact && <div className="lg:col-start-2 lg:row-start-1"><TodaysTasks /></div>}
    <RoutineBlock />
    {!compact && <TodaysTasks />}
  </div>;

  const content = <div className="space-y-6">
      {compact && <nav aria-label="Planner views" className="flex flex-wrap gap-2">
        {sections.map(({ id, label }) => <button key={id} type="button"
          aria-pressed={active === id} onClick={() => openSection(id)}
          className="min-h-11 rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium aria-pressed:bg-indigo-600">
          {label}
        </button>)}
      </nav>}
      <div hidden={compact && active !== 'today'} className="space-y-6">
        {taskForm}
        {!solo && <button type="button" className="neon-action-button" data-variant="outline" aria-expanded={sharing}
          onClick={() => { setVisitedSharing(true); setSharing(open => !open); }}>
          Share tasks
        </button>}
        {visitedSharing && <div hidden={!sharing}>
          <Suspense fallback={loading}><ShareTasks /></Suspense>
        </div>}
        {compact && dailyTasks}
      </div>
      {(!compact || visited.meetings) &&
        <div hidden={compact && active !== 'meetings'}>
          <Suspense fallback={loading}><LifeMeetingPanel initiallyOpen={compact} /></Suspense>
        </div>}
      {!compact && dailyTasks}
      {(!compact || visited.week) &&
        <div hidden={compact && active !== 'week'}>
          <Suspense fallback={loading}><TurboWeekTracker /></Suspense>
        </div>}
    </div>;

  if (solo) return <main className="mx-auto max-w-7xl px-4 py-6">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold">Solo mode</h1>
        <p className="text-slate-300">This device only. Anyone using this app can open Solo.</p></div>
      <button type="button" className="neon-action-button" onClick={async () => {
        const result = await saveAndSync();
        setNotice(result.ok ? 'Saved on this device.' : result.message);
      }}>Save locally</button>
      {notice && <p role="status">{notice}</p>}
      <button type="button" className="neon-action-button" onClick={logout}>Exit Solo / Sign in</button>
    </header>
    {content}
  </main>;
  return <Layout onGoToSection={compact ? key => openSection(key === 'planner' ? 'week' : 'today') : undefined}>
    {content}
  </Layout>;
}

function Workspace({ compact }) {
  const { user, authMode, accountVerified } = useAuth();
  const [offer, setOffer] = useState(() => authMode === 'supabase' && accountVerified && user ? soloOffer(user) : null);
  const [includeRoutine, setRoutine] = useState(false);
  const [failed, setFailed] = useState(false);
  if (offer) return <main className="mx-auto max-w-lg p-5 space-y-5">
    <h1 className="text-2xl font-bold">Bring Solo work into your household?</h1>
    <p>{user.name} · {user.email || user.householdName}</p>
    <p>Copy {offer.tasks} new tasks and {offer.meetings} Life Meetings from this device.
      Your partner may see imported work. The originals stay in Solo.</p>
    {offer.routine && <label className="flex gap-3 items-center">
      <input type="checkbox" className="h-5 w-5" checked={includeRoutine} onChange={event => setRoutine(event.target.checked)} />
      Replace my household routine with my Solo routine
    </label>}
    {failed && <p role="alert">Copy interrupted. Free some device storage and retry. Some items may already be copied.</p>}
    <div className="flex flex-wrap gap-3">
      <button className="neon-action-button" disabled={!offer.tasks && !offer.meetings && !includeRoutine}
        onClick={() => { try { offer.copy(includeRoutine); setOffer(null); } catch { setFailed(true); } }}>Import selected work</button>
      <button className="neon-action-button" onClick={() => setOffer(null)}>Keep separate</button>
    </div>
  </main>;
  return <TaskProvider key={user?.id + ':' + user?.householdId}><PlannerContent compact={compact} /></TaskProvider>;
}

export default function Planner({ compact }) {
  const { user } = useAuth();
  return <Workspace key={user?.id + ':' + user?.householdId} compact={compact} />;
}
