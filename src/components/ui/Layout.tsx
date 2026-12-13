import React, { lazy, Suspense, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { LogOut, Users, Menu } from 'lucide-react';
import { useTask } from '../../contexts/TaskContext';
import appLogo from '../../assets/HeartICON.png';

const SideDrawer = lazy(() => import('./SideDrawer').then(module => ({ default: module.SideDrawer })));

interface LayoutProps {
  children: React.ReactNode;
  onGoToSection?: (key: 'dashboard' | 'planner' | 'routines' | 'meetings' | 'tasks' | 'day') => void;
}

// ?? Main Layout - Your digital home base with style
export const Layout: React.FC<LayoutProps> = ({ children, onGoToSection }) => {
  const { user, partner, logout, magicLinkNotice, socialLinkFeedback, authMode, autoReconnect, cloudReady } = useAuth();
  const { saveAndSync, peerSync, supabaseStatus = { enabled: false, hasClient: false, householdId: null } } = useTask();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerVisited, setDrawerVisited] = useState(false);

  const mainRef = useRef<HTMLDivElement | null>(null);
  const scrollToMain = () => mainRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const [copied, setCopied] = useState(false);
  const copyInvite = async () => {
    if (!user?.inviteCode) return;
    try {
      // Fallback for environments without clipboard API
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(user.inviteCode);
      } else {
        const ta = document.createElement('textarea');
        ta.value = user.inviteCode;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const toggleDrawer = () => {
    setDrawerVisited(true);
    setDrawerOpen(open => !open);
  };
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [syncOk, setSyncOk] = useState(false);
  const handleSync = async () => {
    if (syncBusy) return;
    setSyncBusy(true);
    setSyncMessage('Saving and receiving partner changes.');
    try {
      const result = await saveAndSync();
      setSyncOk(Boolean(result.ok));
      setSyncMessage(result.message + (result.cloud && result.ok ? ` ${result.count} tasks confirmed.` : ''));
    } catch (error) {
      setSyncOk(false);
      setSyncMessage((error as Error).message);
    } finally { setSyncBusy(false); }
  };
  const cloudMessage = !cloudReady ? '' : supabaseStatus.phase === 'saving' ? 'Saving to database.'
    : supabaseStatus.lastError ? `Changes pending: ${supabaseStatus.lastError}`
    : supabaseStatus.lastSavedAt ? `Saved to database · ${supabaseStatus.taskCount ?? 0} tasks · ${new Date(supabaseStatus.lastSavedAt).toLocaleTimeString()}` : '';

  const hasPartnerLink = Boolean(partner);
  const isPeerConnected = peerSync.status.state === 'connected';
  const showConnectionStatus = hasPartnerLink || isPeerConnected;
  const connectionLabel = isPeerConnected ? 'Partner connected' : 'Partner linked';

  return (
  <div className="min-h-screen flex flex-col items-center bg-transparent pt-14 sm:pt-16">
      <div
        className="fixed top-3 right-3 z-[70] flex flex-col gap-2 items-end"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)', right: 'calc(env(safe-area-inset-right, 0px) + 12px)' }}
      >
        {magicLinkNotice && (
          <div className="px-3 py-2 rounded-full bg-slate-900 text-slate-100 text-[11px] border border-slate-700 shadow-lg">
            {magicLinkNotice.message}
          </div>
        )}
        {showConnectionStatus && (
          <div className="px-3 py-2 rounded-full bg-slate-900 text-slate-100 text-[11px] border border-slate-700 shadow-lg">
            <span data-link-badge>{connectionLabel}</span>
          </div>
        )}
      </div>
      {/* App Header (scrolls with content; only hamburger stays fixed) */}
      <header className="w-full flex justify-center px-4 sm:px-6" data-tag="app-header">
        {/* Corner control: hamburger fixed at top-left */}
        <button
          onClick={toggleDrawer}
          className="neon-icon-button fixed z-[65]"
          aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
          data-testid="hamburger-btn"
          data-tag="hamburger"
          style={{
            top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
            left: 'calc(env(safe-area-inset-left, 0px) + 12px)'
          }}
        >
          <Menu className="h-5 w-5 sm:h-5 sm:w-5" />
        </button>
        <div className="w-full max-w-[80vw]">
          <div className="flex justify-between items-start gap-3 sm:items-center h-auto sm:h-16 pt-2">
            {/* Left: App identity (hamburger moved to absolute rail) */}
            <div className="flex items-center space-x-3" data-tag="header-left">
              <img src={appLogo} alt="" className="hidden sm:block h-12 w-12 rounded-xl" />
              <div className="hidden sm:block">
                <h1 className="text-xl font-bold text-slate-100 tracking-wide">
                  Couples To-Do
                </h1>
                <p className="text-[10px] text-slate-400 tracking-wide">
                  ?? Jarvis-level organization
                </p>
              </div>
            </div>

            {/* Right: Partner pill (if any); inline user block hidden (floating variant used) */}
            <div className="flex items-center space-x-4" data-tag="header-right">
              {partner && (
                <div className="hidden md:flex items-center space-x-2 bg-slate-800/70 px-3 py-1 rounded-full border border-slate-600">
                  <Users className="h-4 w-4 text-indigo-400" />
                  <span className="text-xs text-slate-300 font-medium tracking-wide">
                    {partner.name}
                  </span>
                </div>
              )}
              <div className="flex items-center space-x-3" data-tag="user-block-inline">
                <div className="text-right" data-tag="user-identifiers">
                  <p className="text-sm font-medium text-slate-100 leading-tight">{user?.name}</p>
                  <p className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap">
                    <span className="hidden sm:contents">Code: <span className="font-mono bg-slate-800 px-1 rounded border border-slate-600">{user?.inviteCode}</span>
                    <button
                      type="button"
                      onClick={copyInvite}
                      className="px-2 py-[2px] rounded border border-slate-600 text-slate-300 hover:border-indigo-400 hover:text-white transition"
                      title="Copy invite code"
                      data-testid="copy-invite"
                    >Copy</button></span>
                    <button
                      type="button"
                      onClick={() => void handleSync()}
                      disabled={syncBusy}
                      className={`hidden sm:inline-flex px-2 py-[2px] rounded border transition ${syncOk ? 'border-emerald-500 text-emerald-300' : 'border-slate-600 text-slate-300 hover:border-indigo-400 hover:text-white'}`}
                      title="Sync now"
                      data-testid="sync-now"
                    >{syncBusy ? 'Syncing.' : 'Sync'}</button>
                    <button type="button" onClick={() => void handleSync()} disabled={syncBusy}
                      className="px-2 py-[2px] rounded border border-emerald-700 text-emerald-200 hover:border-emerald-400 transition disabled:opacity-50"
                      title="Save a device backup, post changes to the database, and receive your partner's changes"
                      data-testid="save-and-sync">Save &amp; Sync</button>
                    {copied && <span className="text-emerald-400">Copied!</span>}
                  </p>
                  <div role="status" aria-live="polite" className={`mt-1 max-w-md text-[11px] ${supabaseStatus.lastError || (!syncOk && syncMessage && !syncBusy) ? 'text-amber-300' : 'text-slate-400'}`}>
                    {syncBusy || (!syncOk && syncMessage) ? syncMessage : cloudMessage || syncMessage}
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="neon-icon-button"
                  title="Logout"
                  data-tag="logout-button"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main ref={mainRef} className="w-full flex justify-center py-8 px-4 sm:px-6">
        <div className="w-full max-w-[80vw] space-y-8">
          {socialLinkFeedback && <p role={socialLinkFeedback.ok ? 'status' : 'alert'}
          className="mb-4 rounded-lg border border-slate-600 p-3">{socialLinkFeedback.message}</p>}
        {authMode === 'supabase' && !cloudReady && <p role="status" className="mb-4 rounded-lg border border-slate-600 p-3">
          Working locally. {autoReconnect ? 'Automatic reconnect is on.' : 'Tap Save & Sync when you’re ready to reconnect.'}
        </p>}
        {children}
        </div>
      </main>

      {/* Global Footer */}
      <footer className="mt-auto w-full flex justify-center pb-8 px-4 sm:px-6">
        <div className="w-full max-w-[80vw] text-center text-slate-400 text-xs leading-relaxed">
          <div>
            c {new Date().getFullYear()} StarkServices&Systems
          </div>
          <div className="mt-1 text-slate-500">
            Made lovingly by Jelani Starks for his beautiful wife Tachyana, a free way to help couples stay organized with ADHD
          </div>
        </div>
      </footer>

      {/* Jarvis-style Help Bubble */}
      <div className="fixed bottom-6 right-6 z-40" data-tag="help-bubble">
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-3 rounded-full shadow-lg hover:shadow-xl transition-shadow cursor-pointer group">
          <div className="h-6 w-6 flex items-center justify-center">
            ??
          </div>
          
          {/* Tooltip */}
          <div className="absolute bottom-full right-0 mb-2 w-64 bg-gray-900 text-white text-sm rounded-lg p-3 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            <div className="absolute bottom-0 right-4 w-0 h-0 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-gray-900 transform translate-y-full"></div>
            <p className="font-medium mb-1">?? ADHD-Friendly Tips:</p>
            <ul className="text-xs space-y-1">
              <li> Priority A = "Do this NOW or face chaos" ??</li>
              <li> Drag tasks between days like a productivity wizard ????</li>
              <li> Share tasks with your partner for ultimate teamwork ??</li>
              <li> Color-code everything because pretty = productive ?</li>
            </ul>
          </div>
        </div>
      </div>
      {drawerVisited && <Suspense fallback={drawerOpen ? <p role="status">Opening menu…</p> : null}>
        <SideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} variant="drawer"
          onGoToSection={key => {
            onGoToSection?.(key);
            scrollToMain();
          }}
        />
      </Suspense>}
    </div>
  );
};


