import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { finishSocialSignIn } from '../data/socialSignIn';
import { forgetDeviceWorkspace, migrateDeviceWorkspace, readDeviceWorkspace, rememberDeviceWorkspace } from '../data/deviceWorkspace';
import type { Session } from '@supabase/supabase-js';
import type { User, AuthState } from '../types';
import { storage, STORAGE_KEYS, generateId, generateInviteCode } from '../utils';
import { getSupabaseClient, getSupabaseEnv, isSupabaseAuthEnabled } from '../utils/supabaseClient';
import {
  joinHousehold,
  leaveHousehold,
  loadAccountSnapshot,
  updateProfile,
} from '../data/accountRepository';

const reconnectOwnerKey = 'couples-reconnect-owner';

type AuthMode = 'supabase' | 'demo';

interface AuthNotice {
  message: string;
  sentAt: string;
}

interface AuthContextType extends AuthState {
  authMode: AuthMode;
  accountVerified: boolean;
  cloudReady: boolean;
  pauseCloud: () => void;
  autoReconnect: boolean;
  setAutoReconnect: (value: boolean) => void;
  reauthRequired: boolean;
  offlineAvailable: boolean;
  openOfflineWorkspace: () => void;
  checkCloudSession: () => Promise<'ready' | 'restored' | 'offline' | 'sign-in'>;
  authError: string | null;
  authNotice: AuthNotice | null;
  socialLinkFeedback: { ok: boolean; message: string } | null;
  login: (name: string, email?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  linkPartner: (inviteCode: string) => Promise<boolean>;
  unlinkPartner: () => void;
  updateUser: (updates: Partial<User>) => void;
  clearAuthFeedback: () => void;
  requestMagicLinkForSync: () => Promise<boolean>;
  magicLinkNotice: AuthNotice | null;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

const readDemoState = (): AuthState => {
  const user = storage.get<User>(STORAGE_KEYS.USER);
  const partner = storage.get<User>(STORAGE_KEYS.PARTNER);
  return { user, partner, isAuthenticated: Boolean(user), isLoading: false };
};

const persistSnapshot = (user: User, partner: User | null) => {
  storage.set(STORAGE_KEYS.USER, user);
  if (partner) storage.set(STORAGE_KEYS.PARTNER, partner);
  else storage.remove(STORAGE_KEYS.PARTNER);
};

const clearAccountCache = () => {
  storage.remove(STORAGE_KEYS.USER);
  storage.remove(STORAGE_KEYS.PARTNER);
  storage.remove(STORAGE_KEYS.TASKS);
  storage.remove(STORAGE_KEYS.TASKS_YDOC);
  storage.remove(STORAGE_KEYS.ROUTINES);
  storage.remove(STORAGE_KEYS.LIFE_MEETINGS);
  storage.remove(STORAGE_KEYS.SUPABASE_SESSION);
  storage.remove(STORAGE_KEYS.SUPABASE_TRUSTED);
  storage.remove(STORAGE_KEYS.SUPABASE_OFFLINE_TOKEN);
};

export const AuthProvider: React.FC<{
  children: React.ReactNode;
  initialUser?: User;
  initialPartner?: User;
}> = ({ children, initialUser, initialPartner }) => {
  const supabase = useMemo(() => getSupabaseClient(), []);
  const authMode: AuthMode = useMemo(
    () => (isSupabaseAuthEnabled() && supabase ? 'supabase' : 'demo'),
    [supabase],
  );

  const backend = getSupabaseEnv().url;
  const [connected, setCloudReady] = useState(false);
  const [autoReconnect, setAuto] = useState(() => storage.get<boolean>('couples-auto-reconnect') === true);
  const setAutoReconnect = (value: boolean) => {
    storage.set('couples-auto-reconnect', value);
    setAuto(value);
  };
  const [paused, setPaused] = useState(() => storage.get<boolean>('couples-sync-paused') === true);
  const pauseCloud = useCallback(() => {
    storage.set('couples-sync-paused', true);
    setPaused(true);
  }, []);
  const resumeCloud = () => {
    storage.remove('couples-sync-paused');
    setPaused(false);
  };
  const cloudReady = connected && !paused && navigator.onLine !== false;
  const [reauthRequired, setReauthRequired] = useState(false);
  const localOwner = React.useRef<string | null>(sessionStorage.getItem(reconnectOwnerKey));
  const activeAccount = React.useRef<string | null>(null);
  const authEpoch = React.useRef(0);

  const openOfflineWorkspace = useCallback(() => {
    const saved = readDeviceWorkspace(backend);
    if (!saved) return;
    pauseCloud();
    localOwner.current = saved.user.id;
    activeAccount.current = saved.user.id;
    setCloudReady(false);
    setReauthRequired(false);
    setAuthState({ user: saved.user, partner: saved.partner, isAuthenticated: true, isLoading: false });
  }, [backend, pauseCloud]);

  const [authState, setAuthState] = useState<AuthState>(() => {
    if (initialUser) {
      return {
        user: initialUser,
        partner: initialPartner ?? null,
        isAuthenticated: true,
        isLoading: false,
      };
    }
    return authMode === 'demo'
      ? readDemoState()
      : { user: null, partner: null, isAuthenticated: false, isLoading: true };
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<AuthNotice | null>(null);
  const [socialLinkFeedback, setSocialLinkFeedback] = useState<AuthContextType['socialLinkFeedback']>(null);

  const clearAuthFeedback = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
    setSocialLinkFeedback(null);
  }, []);

  const hydrateSession = useCallback(async (session: Session | null) => {
    if (!supabase || authMode !== 'supabase') return;
    const epoch = authEpoch.current;
    if (!session) {
      if (activeAccount.current) pauseCloud();
      setCloudReady(false);
      if (!activeAccount.current) setAuthState({ user: null, partner: null, isAuthenticated: false, isLoading: false });
      else setAuthState(previous => ({ ...previous, isLoading: false }));
      return;
    }

    if (localOwner.current && localOwner.current !== session.user.id) {
      setAuthError('Sign in with the account that owns this saved workspace.');
      setAuthState(previous => ({ ...previous, isLoading: false }));
      return;
    }
    setAuthState(previous => previous.isAuthenticated ? previous : { ...previous, isLoading: true });
    try {
      const snapshot = await loadAccountSnapshot(supabase, session.user);
      if (epoch !== authEpoch.current) return false;
      migrateDeviceWorkspace(snapshot.user, storage.get<User>(STORAGE_KEYS.USER));
      if (backend) rememberDeviceWorkspace({ backend, ...snapshot });
      persistSnapshot(snapshot.user, snapshot.partner);
      activeAccount.current = session.user.id;
      localOwner.current = null;
      sessionStorage.removeItem(reconnectOwnerKey);
      setCloudReady(true);
      setReauthRequired(false);
      setAuthState({
        ...snapshot,
        isAuthenticated: true,
        isLoading: false,
      });
      setAuthError(null);
      return true;
    } catch (error) {
      if (epoch !== authEpoch.current) return false;
      setCloudReady(false);
      setAuthError((error as Error).message);
      setAuthState(previous => ({ ...previous, isLoading: false }));
    }
  }, [authMode, backend, supabase, pauseCloud]);

  useEffect(() => {
    if (initialUser || authMode === 'demo' || !supabase) return;
    let active = true;
    const fallback = () => {
      if (!active || activeAccount.current) return;
      if (readDeviceWorkspace(backend)) openOfflineWorkspace();
      else setAuthState(previous => ({ ...previous, isLoading: false }));
    };
    const unlockTimer = window.setTimeout(fallback, 3000);

    const callback = finishSocialSignIn(supabase);
    if (callback) {
      void callback.result.then(() => {
        if (active && callback.linking) setSocialLinkFeedback({
          ok: true, message: 'Account linked. You can use this provider to sign into your existing household.',
        });
      }).catch(error => {
        if (!active) return;
        const message = (error as Error).message;
        if (callback.linking) setSocialLinkFeedback({ ok: false, message });
        else setAuthError(message);
        setAuthState(previous => ({ ...previous, isLoading: false }));
      });
    } else if (navigator.onLine !== false) void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthError(error.message);
        fallback();
        return;
      }
      if (data.session) void hydrateSession(data.session).then(ok => { if (!ok) fallback(); });
      else { window.clearTimeout(unlockTimer); setAuthState(previous => ({ ...previous, isLoading: false })); }
    }).catch(() => {
      fallback();
    });
    else fallback();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && navigator.onLine !== false) void hydrateSession(session);
    });

    return () => {
      active = false;
      window.clearTimeout(unlockTimer);
      listener.subscription.unsubscribe();
    };
  }, [authMode, backend, hydrateSession, initialUser, supabase, openOfflineWorkspace]);

  const login = async (name: string, email?: string) => {
    if (authMode !== 'demo') throw new Error('Use email and password to sign in.');
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Please enter your name.');

    const existing = storage.get<User>(STORAGE_KEYS.USER);
    const now = new Date().toISOString();
    const user: User = {
      id: existing?.id ?? generateId(),
      name: trimmedName,
      email: email?.trim() || existing?.email,
      inviteCode: existing?.inviteCode ?? generateInviteCode(),
      color: existing?.color ?? '#ec4899',
      createdAt: existing?.createdAt ?? now,
    };
    persistSnapshot(user, storage.get<User>(STORAGE_KEYS.PARTNER));
    setAuthState(previous => ({ ...previous, user, isAuthenticated: true, isLoading: false }));
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase || authMode !== 'supabase') throw new Error('Supabase is not configured yet.');
    clearAuthFeedback();
    setAuthState(previous => ({ ...previous, isLoading: true }));
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || (localOwner.current && data.user?.id !== localOwner.current)) {
      const message = error?.message ?? 'Sign in with the account that owns this saved workspace.';
      if (!error) await supabase.auth.signOut({ scope: 'local' });
      setAuthState(previous => ({ ...previous, isLoading: false }));
      setAuthError(message);
      throw new Error(message);
    }
    await hydrateSession(data.session);
  };

  const signUp = async (name: string, email: string, password: string) => {
    if (!supabase || authMode !== 'supabase') throw new Error('Supabase is not configured yet.');
    if (localOwner.current) throw new Error('Use your original account to reconnect this saved workspace.');
    clearAuthFeedback();
    setAuthState(previous => ({ ...previous, isLoading: true }));
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim() } },
    });
    if (error) {
      setAuthState(previous => ({ ...previous, isLoading: false }));
      setAuthError(error.message);
      throw error;
    }
    if (data.session) {
      await hydrateSession(data.session);
      return;
    }
    setAuthState({ user: null, partner: null, isAuthenticated: false, isLoading: false });
    setAuthNotice({
      message: 'Account created. Check your email to confirm it, then sign in.',
      sentAt: new Date().toISOString(),
    });
  };

  const logout = () => {
    authEpoch.current++;
    activeAccount.current = null;
    localOwner.current = null;
    resumeCloud();
    forgetDeviceWorkspace();
    sessionStorage.removeItem(reconnectOwnerKey);
    setCloudReady(false);
    setReauthRequired(false);
    if (supabase && authMode === 'supabase') void supabase.auth.signOut();
    clearAccountCache();
    clearAuthFeedback();
    setAuthState({ user: null, partner: null, isAuthenticated: false, isLoading: false });
  };

  const linkPartner = async (inviteCode: string): Promise<boolean> => {
    clearAuthFeedback();
    const code = inviteCode.trim().toUpperCase();
    const requiredLength = authMode === 'supabase' ? 8 : 6;
    if (code.length !== requiredLength) {
      setAuthError(`Invite codes are ${requiredLength} characters.`);
      return false;
    }

    if (supabase && authMode === 'supabase') {
      try {
        await joinHousehold(supabase, code);
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session) throw error ?? new Error('Your session expired. Please sign in again.');
        await hydrateSession(data.session);
        setAuthNotice({ message: 'You and your partner are connected!', sentAt: new Date().toISOString() });
        return true;
      } catch (error) {
        setAuthError((error as Error).message);
        return false;
      }
    }

    if (!authState.user) return false;
    const partner: User = {
      id: generateId(),
      name: 'Demo Partner',
      inviteCode: code,
      color: '#3b82f6',
      createdAt: new Date().toISOString(),
    };
    const user = { ...authState.user, partnerId: partner.id };
    persistSnapshot(user, partner);
    setAuthState(previous => ({ ...previous, user, partner }));
    return true;
  };

  const unlinkPartner = () => {
    if (!authState.user) return;
    if (supabase && authMode === 'supabase') {
      void (async () => {
        try {
          await leaveHousehold(supabase);
          const { data, error } = await supabase.auth.getSession();
          if (error || !data.session) throw error ?? new Error('Your session expired.');
          await hydrateSession(data.session);
          setAuthNotice({ message: 'Partner connection removed.', sentAt: new Date().toISOString() });
        } catch (error) {
          setAuthError((error as Error).message);
        }
      })();
      return;
    }

    const user = { ...authState.user };
    delete user.partnerId;
    persistSnapshot(user, null);
    setAuthState(previous => ({ ...previous, user, partner: null }));
  };

  const updateUser = (updates: Partial<User>) => {
    if (!authState.user) return;
    const user = { ...authState.user, ...updates };
    persistSnapshot(user, authState.partner);
    setAuthState(previous => ({ ...previous, user }));
    if (supabase && authMode === 'supabase') {
      void updateProfile(supabase, user.id, updates).catch(error => setAuthError(error.message));
    }
  };

  const probeCloud = async (): Promise<'ready' | 'restored' | 'offline' | 'sign-in'> => {
    if (!supabase || !backend || navigator.onLine === false) return 'offline';
    const { publishableKey } = getSupabaseEnv();
    try {
      const response = await fetch(backend.replace(/\/$/, '') + '/auth/v1/settings', {
        headers: { apikey: publishableKey || '' },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return 'offline';
      const { data, error } = await supabase.auth.getSession();
      if (!error && data.session?.user.id === authState.user?.id) {
        if (cloudReady) return 'ready';
        return await hydrateSession(data.session) ? 'restored' : 'offline';
      }
      if (error && ![400, 401, 403].includes(error.status ?? 0) && error.name !== 'AuthSessionMissingError') return 'offline';
      localOwner.current = authState.user?.id ?? null;
      if (localOwner.current) sessionStorage.setItem(reconnectOwnerKey, localOwner.current);
      setCloudReady(false);
      setReauthRequired(true);
      return 'sign-in';
    } catch {
      return 'offline';
    }
  };

  const requestMagicLinkForSync = async () => false;

  const resetPassword = async (email: string) => {
    if (!supabase || authMode !== 'supabase') throw new Error('Supabase is not configured yet.');
    clearAuthFeedback();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) throw new Error('Please enter your email first.');
    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    setAuthNotice({
      message: 'Password reset email sent. Check your inbox for the link.',
      sentAt: new Date().toISOString(),
    });
  };

  const checkCloudSession = async () => {
    const epoch = authEpoch.current;
    const result = await probeCloud();
    if (epoch !== authEpoch.current) return 'offline' as const;
    if (result === 'ready' || result === 'restored') resumeCloud();
    else pauseCloud();
    return result;
  };

  useEffect(() => {
    if (authMode !== 'supabase' || !authState.user) return;
    if (navigator.onLine === false) pauseCloud();
    window.addEventListener('offline', pauseCloud);
    return () => window.removeEventListener('offline', pauseCloud);
  }, [authMode, authState.user, pauseCloud]);

  const latestCheck = React.useRef(checkCloudSession);
  useEffect(() => { latestCheck.current = checkCloudSession; });
  useEffect(() => {
    if (!autoReconnect || !paused || !authState.user || reauthRequired || authMode !== 'supabase') return;
    let busy = false;
    const retry = async () => {
      if (busy || navigator.onLine === false || document.hidden) return;
      busy = true;
      try { await latestCheck.current(); } finally { busy = false; }
    };
    const timer = window.setInterval(retry, 30000);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [autoReconnect, paused, authState.user?.id, reauthRequired, authMode]);

  const changePassword = async (password: string) => {
    if (!supabase || authMode !== 'supabase') throw new Error('Password changes require Supabase authentication.');
    if (password.length < 8) throw new Error('Password must be at least 8 characters.');
    clearAuthFeedback();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    setAuthNotice({ message: 'Password updated successfully.', sentAt: new Date().toISOString() });
  };

  const value: AuthContextType = {
    ...authState,
    authMode,
    accountVerified: connected, cloudReady, pauseCloud, autoReconnect, setAutoReconnect,
    reauthRequired,
    offlineAvailable: Boolean(readDeviceWorkspace(backend)),
    openOfflineWorkspace,
    checkCloudSession,
    authError,
    authNotice,
    socialLinkFeedback,
    login,
    signIn,
    signUp,
    logout,
    linkPartner,
    unlinkPartner,
    updateUser,
    clearAuthFeedback,
    requestMagicLinkForSync,
    magicLinkNotice: authNotice,
    resetPassword,
    changePassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

const soloUser: User = {
  id: 'device-solo', name: 'Solo', color: '#818cf8', inviteCode: '',
  createdAt: new Date(0).toISOString(),
};

// Keep late session callbacks outside the local planner.
export function SoloProvider({ children, close }: { children: React.ReactNode; close: () => void }) {
  const parent = useAuth();
  const unavailable = async (): Promise<never> => { throw new Error('Sign in to use account features.'); };
  const value: AuthContextType = {
    ...parent, accountVerified: false, pauseCloud: () => {}, user: soloUser, partner: null, authMode: 'demo', isLoading: false,
    isAuthenticated: false, cloudReady: false, reauthRequired: false,
    offlineAvailable: false, authError: null, authNotice: null, magicLinkNotice: null,
    socialLinkFeedback: null, logout: close, openOfflineWorkspace: close,
    checkCloudSession: async () => 'offline', requestMagicLinkForSync: async () => false,
    linkPartner: async () => false, unlinkPartner: () => {}, updateUser: () => {},
    login: unavailable, signIn: unavailable, signUp: unavailable,
    changePassword: unavailable, resetPassword: unavailable,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
