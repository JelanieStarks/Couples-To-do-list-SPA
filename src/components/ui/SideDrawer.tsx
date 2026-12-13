/**
 * SideDrawer
 * Slide-out hub for completed tasks, trash, partner linking, sync status, and advanced settings.
 * Supports drawer and full-screen variants with the same neon treatment.
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTask } from '../../contexts/TaskContext';
import { CheckCircle2, Trash2, RotateCcw, XCircle, Inbox, LayoutGrid, CalendarDays, User2, Brain, Settings, ChevronDown, RadioTower, Eye, EyeOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import ExportTasks from '../tasks/ExportTasks';
import { BuddyLinkGarage } from '../auth/BuddyLinkGarage';
import { SyncPanel } from '../sync/SyncPanel';
import { AIImport } from '../tasks/AIImport';
import { STORAGE_KEYS, storage } from '../../utils';
import { emitSettingsEvent } from '../../utils/settings';
import { downloadWorkspace } from '../../data/exportWorkspace';
import pkg from '../../../package.json';
import { androidUpdates, isAndroidApp } from '../../utils/androidUpdates';
import { AppUpdatesPanel } from './AppUpdatesPanel';
import { LinkedSignInMethods } from '../auth/LinkedSignInMethods';

const readSettings = () => {
  try {
    return storage.get<any>(STORAGE_KEYS.SETTINGS) || {};
  } catch {
    return {};
  }
};

interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  // drawer: right-side panel; full: full-screen overlay
  variant?: 'drawer' | 'full';
  onGoToSection?: (key: 'dashboard' | 'planner' | 'routines' | 'meetings' | 'tasks' | 'day') => void;
}

// 🛠 Side Drawer - Archive & Deleted Tasks Management
export const SideDrawer: React.FC<SideDrawerProps> = ({ open, onClose, variant = 'drawer', onGoToSection }) => {
  const { getCompletedTasks, getDeletedTasks, restoreTask, hardDeleteTask, toggleTaskComplete, saveAndSync, supabaseStatus } = useTask() as any;
  const { user, partner, autoReconnect, setAutoReconnect, authMode, authError, authNotice, changePassword, clearAuthFeedback } = useAuth();
  const [release, setRelease] = useState('Couples2Do · Version ' + pkg.version);
  useEffect(() => {
    if (!isAndroidApp()) return;
    void androidUpdates.getInfo().then(({ version, build, beta }) => {
      setRelease(`Couples2Do${beta ? ' Beta' : ''} · Version ${version} · Build ${build}`);
    }).catch(() => {});
  }, []);
  const completed = getCompletedTasks()
    .slice()
    .sort((a:any,b:any) => {
      if (a.completedAt && b.completedAt) return new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime();
      if (a.completedAt) return -1;
      if (b.completedAt) return 1;
      return 0;
    });
  const deleted = getDeletedTasks()
    .slice()
    .sort((a:any,b:any) => {
      if (a.deletedAt && b.deletedAt) return new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime();
      if (a.deletedAt) return -1;
      if (b.deletedAt) return 1;
      return 0;
    });
  const [saveReceipt, setSaveReceipt] = useState('');
  const [savingCloud, setSavingCloud] = useState(false);
  const saveCloud = async () => {
    setSavingCloud(true);
    try { const result = await saveAndSync(); setSaveReceipt(result.message); }
    catch (error) { setSaveReceipt((error as Error).message); }
    finally { setSavingCloud(false); }
  };
  const [showCompleted, setShowCompleted] = useState(true);
  const [showDeleted, setShowDeleted] = useState(true);

  const handleKey = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) onClose();
  }, [open, onClose]);

  const firstNavItemRef = useRef<HTMLButtonElement | null>(null);
  const resizingRef = useRef(false);
  const dragStateRef = useRef<{ startX: number; startWidth: number }>({ startX: 0, startWidth: 0 });
  const [widthPx, setWidthPx] = useState<number | null>(null);

  type DrawerSectionKey = 'export' | 'ai' | 'partner' | 'sync' | 'settings';
  const sectionRefs: Record<DrawerSectionKey, React.RefObject<HTMLDivElement | null>> = {
    export: useRef<HTMLDivElement | null>(null),
    ai: useRef<HTMLDivElement | null>(null),
    partner: useRef<HTMLDivElement | null>(null),
    sync: useRef<HTMLDivElement | null>(null),
    settings: useRef<HTMLDivElement | null>(null),
  };

  const [panel, setPanel] = useState<DrawerSectionKey | 'archives' | null>(null);
  React.useEffect(() => { if (!open) setPanel(null); }, [open]);
  const scrollToSection = (key: DrawerSectionKey) => {
    setPanel(key);
    const ref = sectionRefs[key];
    const el = ref.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const initialSettings = React.useMemo(() => readSettings(), []);
  const [textScale, setTextScale] = useState<number>(() => {
    const saved = initialSettings.textScale;
    return typeof saved === 'number' ? saved : 1;
  });
  const [newPassword, setNewPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const persistSettings = useCallback((mutator: (prev: Record<string, any>) => Record<string, any>) => {
    const next = mutator(readSettings());
    storage.set(STORAGE_KEYS.SETTINGS, next);
    emitSettingsEvent();
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--font-scale', String(textScale));
    }
  }, [textScale]);

  const applyTextScale = useCallback((v: number) => {
    setTextScale(v);
    persistSettings(prev => ({ ...prev, textScale: v }));
  }, [persistSettings]);

  const handleChangePassword = useCallback(async () => {
    if (newPassword.length < 8 || newPassword !== passwordConfirmation || isChangingPassword) return;
    setIsChangingPassword(true);
    clearAuthFeedback();
    try {
      await changePassword(newPassword);
      setNewPassword('');
      setPasswordConfirmation('');
    } catch {
      // AuthContext exposes the error in the settings panel.
    } finally {
      setIsChangingPassword(false);
    }
  }, [changePassword, clearAuthFeedback, isChangingPassword, newPassword, passwordConfirmation]);

  type NavItem = {
    icon: LucideIcon;
    label: string;
    testId: string;
    action?: () => void;
    targetSection?: DrawerSectionKey;
    closeAfter?: boolean;
  };

  const navItems: NavItem[] = [
    { icon: LayoutGrid, label: 'Dashboard', testId: 'nav-dashboard', action: () => onGoToSection?.('dashboard'), closeAfter: true },
    { icon: CheckCircle2, label: 'Tasks', testId: 'nav-tasks', action: () => onGoToSection?.('tasks'), closeAfter: true },
    { icon: CalendarDays, label: 'Day calendar', testId: 'nav-day', action: () => onGoToSection?.('day'), closeAfter: true },
    { icon: RotateCcw, label: 'Routines', testId: 'nav-routines', action: () => onGoToSection?.('routines'), closeAfter: true },
    { icon: User2, label: 'Life Meetings', testId: 'nav-meetings', action: () => onGoToSection?.('meetings'), closeAfter: true },
    { icon: CalendarDays, label: 'Weekly Planner', testId: 'nav-planner', action: () => onGoToSection?.('planner'), closeAfter: true },
    { icon: Inbox, label: 'Archives', testId: 'nav-archives', action: () => setPanel('archives') },
    { icon: Inbox, label: 'Export', testId: 'nav-export', targetSection: 'export' },
    { icon: Brain, label: 'AI Import', testId: 'nav-ai', targetSection: 'ai' },
    { icon: User2, label: 'Partner', testId: 'nav-partner', targetSection: 'partner' },
    { icon: RadioTower, label: 'Sync', testId: 'nav-sync', targetSection: 'sync' },
    { icon: Settings, label: 'Settings', testId: 'nav-settings', targetSection: 'settings' },
  ];

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));
  const computeDefaultWidth = () => {
    if (typeof window === 'undefined') return 720;
    const vw = window.innerWidth;
    // targets by breakpoint, capped by viewport
    const target = vw >= 1280 ? 1040 : vw >= 1024 ? 880 : vw >= 768 ? 720 : vw;
    return clamp(target, Math.min(320, vw), Math.floor(vw * 0.95));
  };

  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleKey]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    queueMicrotask(() => firstNavItemRef.current?.focus());
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // Initialize width for drawer variant and keep it within current viewport
  useEffect(() => {
    if (variant !== 'drawer') return;
    const updateWidth = () => {
      setWidthPx((prev) => {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const maxW = Math.floor(vw * 0.95);
        const minW = Math.min(320, vw);
        if (prev == null) return computeDefaultWidth();
        return clamp(prev, minW, Math.min(1040, maxW));
      });
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [variant]);

  const onResizeMouseDown = (e: React.MouseEvent) => {
    if (variant !== 'drawer') return;
    e.preventDefault();
    const startX = e.clientX;
    // if widthPx not set yet, compute from element width
    const panel = document.querySelector('[data-tag="drawer-panel"]') as HTMLElement | null;
    const rectWidth = panel ? panel.getBoundingClientRect().width : computeDefaultWidth();
    dragStateRef.current = { startX, startWidth: widthPx ?? rectWidth };
    resizingRef.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const delta = ev.clientX - dragStateRef.current.startX; // moving right increases width
      const vw = window.innerWidth;
      const maxW = Math.min(1040, Math.floor(vw * 0.95));
      const minW = Math.min(320, vw);
      setWidthPx(clamp(dragStateRef.current.startWidth + delta, minW, maxW));
    };
    const onUp = () => {
      resizingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  const content = (
    <div
      className={`fixed inset-0 ${variant === 'full' ? 'z-[9999]' : 'z-[80]'} ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!open}
      data-testid="drawer-root"
      data-tag="drawer-root"
    >
      {/* Backdrop only for full-screen variant */}
      {open && (
        <div
          className={`absolute inset-0 bg-slate-950/80 backdrop-blur-md transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
          onClick={onClose}
          data-testid="drawer-backdrop"
        />
      )}
      {/* Drawer / Full-screen Panel */}
      <aside data-planner-drawer inert={!open} data-compact={!panel}
        className={[
          'transform transition-transform duration-500 ease-[cubic-bezier(.18,.89,.32,1.05)] flex flex-col rounded-none shadow-2xl',
          variant === 'full'
            ? `${open ? 'translate-x-0' : '-translate-x-full'} fixed inset-0 w-screen h-screen bg-slate-900 text-slate-100`
            : `${open ? 'translate-x-0' : '-translate-x-full'} absolute top-0 left-0 h-full w-full max-w-none md:max-w-[720px] lg:max-w-[880px] xl:max-w-[1040px] neon-hype-panel rainbow-crunch-border !border-slate-700/60 overflow-hidden`
        ].join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label="Menu and archives"
        data-testid="side-drawer"
        data-open={open || undefined}
        data-tag="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        style={{ pointerEvents: 'auto', width: variant === 'drawer' ? widthPx ?? undefined : undefined }}
      >
  {/* Resize handle (right edge) for drawer variant on md+ screens */}
        {variant === 'drawer' && (
          <>
            <div
              onMouseDown={onResizeMouseDown}
              role="separator"
              aria-orientation="vertical"
              title="Drag to resize"
              data-testid="drawer-resize-handle"
              className="hidden md:block absolute right-0 top-0 h-full w-2 cursor-ew-resize hover:bg-slate-500/10"
            />
            <div
              onMouseDown={onResizeMouseDown}
              title="Drag to resize"
              className="hidden md:flex absolute right-0 bottom-0 h-4 w-4 items-end justify-end cursor-nwse-resize"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" className="opacity-60">
                <path d="M10 10H7M10 7H4M10 4H1" stroke="currentColor" strokeWidth="1" />
              </svg>
            </div>
          </>
        )}
        <div className={`flex items-center justify-between mb-4 pb-2 border-b border-slate-700/60 ${variant === 'full' ? 'px-3' : 'px-1'}`} data-testid="drawer-header" data-tag="drawer-header">
          <h2 className="text-sm font-semibold tracking-wider text-slate-200 uppercase">Menu</h2>
          <button className="neon-icon-button" onClick={onClose} aria-label="Close drawer">✕</button>
        </div>

        {/* Scrollable content area */}
        <div className="flex-1 overflow-y-auto">
          {/* Primary Nav */}
          {panel && <button className="mb-3 px-3 py-2 text-indigo-200" onClick={() => setPanel(null)}>← Menu</button>}
          <nav hidden={!!panel} className={`mb-4 ${variant === 'full' ? 'px-3' : 'px-1'}`} aria-label="Primary" data-tag="drawer-nav">
            <ul className="space-y-1 text-sm font-medium tracking-wide" data-testid="nav-list">
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li key={item.label} style={{ animationDelay: `${idx * 55}ms` }} className="opacity-0 animate-fade-slide-in">
                    <button
                      ref={idx === 0 ? firstNavItemRef : undefined}
                      onClick={() => {
                        if (item.action) {
                          item.action();
                        }
                        if (item.targetSection) {
                          scrollToSection(item.targetSection);
                        }
                        if (item.closeAfter) onClose();
                      }}
                      data-testid={item.testId}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-slate-200 border border-slate-700/40 hover:border-slate-500/50 ${variant === 'full' ? 'bg-slate-800/60 hover:bg-slate-700/60' : 'bg-slate-800/40 hover:bg-slate-700/50'} shadow-sm focus:outline-none focus:ring-2 focus:ring-pink-500/60 focus:ring-offset-2 focus:ring-offset-slate-900`}>
                      <Icon className="h-4 w-4 opacity-80" /> {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* AI Import */}
          <section hidden={panel !== 'ai'} ref={sectionRefs.ai} className={`${variant === 'full' ? 'px-3' : 'px-1'} mb-4 scroll-mt-6`} data-testid="drawer-ai">
            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3 space-y-3">
              <h3 className="text-sm font-semibold text-slate-200">AI Import</h3>
              <AIImport />
            </div>
          </section>

          {/* Export & Share */}
          <section hidden={panel !== 'export'} ref={sectionRefs.export} className={`${variant === 'full' ? 'px-3' : 'px-1'} mb-4 scroll-mt-6`} data-testid="drawer-export">
            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-2">
              <h3 className="text-sm font-semibold text-slate-200 mb-2">Export & Share</h3>
              <div>
                <ExportTasks />
              </div>
            </div>
          </section>

          {/* Partner Manager (Invite code, connect form, color settings) */}
          <section hidden={panel !== 'partner'} ref={sectionRefs.partner} className={`${variant === 'full' ? 'px-3' : 'px-1'} mb-6 scroll-mt-6`} data-testid="drawer-partner">
            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-2">
              <h3 className="text-sm font-semibold text-slate-200 mb-2">Partner & Colors</h3>
              <div>
                <BuddyLinkGarage />
              </div>
            </div>
          </section>

          <section hidden={panel !== 'sync'} ref={sectionRefs.sync} className={`${variant === 'full' ? 'px-3' : 'px-1'} mb-6 scroll-mt-6`} data-testid="drawer-sync">
            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-2">
              <h3 className="text-sm font-semibold text-slate-200 mb-2">Peer Sync</h3>
              <div>
                <SyncPanel />
              </div>
            </div>
          </section>

          {/* Settings */}
          <section hidden={panel !== 'settings'} ref={sectionRefs.settings} className={`${variant === 'full' ? 'px-3' : 'px-1'} mb-6 scroll-mt-6`} data-testid="drawer-settings">
            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
              <h3 className="text-sm font-semibold text-slate-200 mb-3">Settings</h3>
              {authMode === 'supabase' && <label className="flex items-start gap-3 py-4">
                <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={autoReconnect}
                  onChange={event => setAutoReconnect(event.target.checked)} />
                <span>Automatically sync after an outage
                  <span className="block text-sm text-slate-300">Off by default on this device. When off, tap Save &amp; Sync to reconnect.</span>
                </span>
              </label>}
              <div className="space-y-5">
                <div className="neon-hype-panel rainbow-crunch-border p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Text Size</div>
                      <div className="text-[10px] text-slate-500">Adjust app-wide font scale</div>
                    </div>
                    <div className="btn-row max-w-[360px]">
                      {[{ label: 'S', v: 0.9 }, { label: 'D', v: 1 }, { label: 'L', v: 1.1 }, { label: 'XL', v: 1.2 }].map(({ label, v }) => (
                        <button
                          key={label}
                          className="neon-action-button"
                          data-size="sm"
                          data-variant="soft"
                          onClick={() => applyTextScale(v)}
                          data-testid={`drawer-textsize-${label}`}
                          title={`Set text size to ${label}`}
                        >{label}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="drawer-text-size-range" className="block text-[10px] text-slate-400 mb-1">Scale: {textScale.toFixed(2)}x</label>
                    <input
                      id="drawer-text-size-range"
                      type="range"
                      min={0.85}
                      max={1.3}
                      step={0.05}
                      value={textScale}
                      onChange={(e) => applyTextScale(parseFloat(e.target.value))}
                      className="w-full"
                      data-testid="drawer-textsize-range"
                    />
                  </div>
                </div>

                {authMode === 'supabase' && user && <LinkedSignInMethods key={user.id} />}
                {user && <button type="button" className="neon-action-button" data-variant="outline"
                  onClick={() => downloadWorkspace(user)}>Download workspace backup</button>}
                <AppUpdatesPanel />

                <div className="neon-hype-panel rainbow-crunch-border p-4 space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Change Password</div>
                    <div className="text-[10px] text-slate-500">Update your Supabase account password.</div>
                  </div>
                  {authMode === 'supabase' ? (
                    <>
                      <div className="space-y-2">
                        <div className="relative">
                          <input
                            type={showNewPassword ? 'text' : 'password'}
                            className="glow-form-input pr-11"
                            placeholder="New password"
                            minLength={8}
                            value={newPassword}
                            onChange={event => setNewPassword(event.target.value)}
                            autoComplete="new-password"
                            data-testid="drawer-new-password"
                          />
                          <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setShowNewPassword(value => !value)} aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}>
                            {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showPasswordConfirmation ? 'text' : 'password'}
                            className="glow-form-input pr-11"
                            placeholder="Confirm new password"
                            minLength={8}
                            value={passwordConfirmation}
                            onChange={event => setPasswordConfirmation(event.target.value)}
                            autoComplete="new-password"
                            data-testid="drawer-confirm-password"
                          />
                          <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setShowPasswordConfirmation(value => !value)} aria-label={showPasswordConfirmation ? 'Hide password confirmation' : 'Show password confirmation'}>
                            {showPasswordConfirmation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                      <button type="button" className="neon-action-button" data-size="sm" onClick={handleChangePassword} disabled={isChangingPassword || newPassword.length < 8 || newPassword !== passwordConfirmation} data-testid="drawer-change-password">
                        {isChangingPassword ? 'Updating…' : 'Update Password'}
                      </button>
                      {authError && <p role="alert" className="text-[11px] text-rose-300">{authError}</p>}
                      {authNotice && <p role="status" className="text-[11px] text-emerald-300">{authNotice.message}</p>}
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-500">Password changes are available when Supabase authentication is enabled.</p>
                  )}
                </div>

                <div className="neon-hype-panel rainbow-crunch-border p-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Danger Zone</div>
                  <p className="text-[11px] text-slate-400">Clear all locally stored data, including partner links and tasks.</p>
                  <button
                    className="neon-action-button"
                    data-variant="outline"
                    data-size="sm"
                    onClick={() => {
                      if (confirm('Clear all local data? This will remove users, partner link, and tasks.')) {
                        storage.clearAll();
                        window.location.reload();
                      }
                    }}
                    data-testid="drawer-clear-data"
                  >
                    🧹 Clear All Local Data
                  </button>
                </div>
              </div>
            </div>
            <p data-testid="settings-version" className="py-6 text-center text-sm text-slate-300">{release}</p>
          </section>

          <div hidden={panel !== 'archives'}>
          <div className={`mt-1 mb-4 text-[10px] uppercase tracking-wider text-slate-500 font-semibold ${variant === 'full' ? 'px-3' : 'px-1'}`}>Archives</div>

          {/* Completed Tasks Section */}
          <div className={`mb-6 ${variant === 'full' ? 'px-3' : 'px-1'}`}>
            <button
              onClick={() => setShowCompleted(v => !v)}
              className="w-full flex items-center justify-between text-left mb-2 neon-action-button group" data-variant="soft" data-size="sm"
              aria-expanded={showCompleted}
              data-testid="toggle-completed"
            >
              <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> Completed ({completed.length})</span>
              <span className="flex items-center gap-1 text-[10px] opacity-70">
                {showCompleted ? 'Hide' : 'Show'}
                <ChevronDown className={`h-3 w-3 transition-transform duration-300 ${showCompleted ? 'rotate-180' : 'rotate-0'}`} />
              </span>
            </button>
            {showCompleted && (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1 scroll-thin" data-testid="completed-section">
                {completed.length === 0 && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-2"><Inbox className="h-4 w-4" /> None yet</div>
                )}
                {completed.map((task: any) => (
                  <div key={task.id} className="group relative p-2 rounded bg-slate-800/60 border border-slate-700/70">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-medium text-slate-200 line-through opacity-70 break-words">{task.title}</p>
                        {task.completedAt && <p className="text-[9px] text-slate-500 mt-1">Done {new Date(task.completedAt).toLocaleString()}</p>}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => toggleTaskComplete(task.id)}
                          className="neon-icon-button" aria-label="Mark incomplete"
                          title="Mark incomplete"
                        >↺</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Deleted Tasks Section */}
          <div className={`mb-2 ${variant === 'full' ? 'px-3' : 'px-1'}`}>
            <button
              onClick={() => setShowDeleted(v => !v)}
              className="w-full flex items-center justify-between text-left mb-2 neon-action-button group" data-variant="soft" data-size="sm"
              aria-expanded={showDeleted}
              data-testid="toggle-deleted"
            >
              <span className="flex items-center gap-2"><Trash2 className="h-4 w-4" /> Deleted ({deleted.length})</span>
              <span className="flex items-center gap-1 text-[10px] opacity-70">
                {showDeleted ? 'Hide' : 'Show'}
                <ChevronDown className={`h-3 w-3 transition-transform duration-300 ${showDeleted ? 'rotate-180' : 'rotate-0'}`} />
              </span>
            </button>
            {showDeleted && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1 scroll-thin" data-testid="deleted-section">
                {deleted.length === 0 && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-2"><Inbox className="h-4 w-4" /> Trash empty</div>
                )}
                {deleted.map((task: any) => (
                  <div key={task.id} className="group relative p-2 rounded bg-slate-900/60 border border-slate-700/70">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-medium text-slate-300 break-words">{task.title}</p>
                        {task.deletedAt && <p className="text-[9px] text-slate-500 mt-1">Deleted {new Date(task.deletedAt).toLocaleString()}</p>}
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => restoreTask(task.id)}
                          className="neon-icon-button" aria-label="Restore task"
                          title="Restore"
                        ><RotateCcw className="h-4 w-4" /></button>
                        <button
                          onClick={() => { if (confirm('Remove this deleted task from the active device? Its sync tombstone will be retained.')) hardDeleteTask(task.id); }}
                          className="neon-icon-button" aria-label="Remove task locally" title="Remove locally"
                        ><XCircle className="h-4 w-4 text-rose-400" /></button>
                      </div>
                    </div>
                  </div>
                ))}
                {deleted.length > 0 && (
                  <button
                    onClick={() => { if (confirm('Remove deleted tasks from this device? Their sync tombstones will be retained.')) { deleted.forEach((t:any)=> hardDeleteTask(t.id)); } }}
                    className="w-full mt-2 neon-action-button" data-variant="outline" data-size="xs"
                    data-testid="empty-trash"
                  >🗑️ Empty Trash</button>
                )}
              </div>
            )}
          </div>
        </div>

        </div>
        <div hidden={panel !== 'archives'} className={`mt-auto pt-4 border-t border-slate-700/60 space-y-3 ${variant === 'full' ? 'px-3' : 'px-1'}`}>
          <p className="text-[10px] text-slate-500">⚠️ Deleted tasks are retained locally until permanently removed.</p>

        </div>
      </aside>
    </div>
  );

  if (!portalTarget) return content;
  return createPortal(content, portalTarget);
};

