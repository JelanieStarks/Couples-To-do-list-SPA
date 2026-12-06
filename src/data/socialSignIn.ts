import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseEnv } from '../utils/supabaseClient';

export const socialProviders = [
  { id: 'google', label: 'Google' },
  { id: 'azure', label: 'Microsoft' },
  { id: 'apple', label: 'Apple' },
] as const;
export type SocialProvider = typeof socialProviders[number]['id'];

type ExtensionIdentity = {
  getRedirectURL(path: string): string;
  launchWebAuthFlow(options: { url: string; interactive: boolean }): Promise<string | undefined>;
};

function extensionIdentity() {
  return (globalThis as typeof globalThis & { chrome?: { identity?: ExtensionIdentity } }).chrome?.identity;
}

export function canUseSocialSignIn() {
  return location.protocol === 'https:' ||
    (location.protocol === 'chrome-extension:' && Boolean(extensionIdentity()));
}

const storageKey = 'couples-social-oauth';
const verifier = storageKey + '-code-verifier';
const returnQuery = storageKey + '-return-query';
const pendingLinkKey = storageKey + '-pending-link';
type PendingLink = { ownerId: string; provider: SocialProvider };

function oauthClient(session?: Session) {
  const { url, publishableKey } = getSupabaseEnv();
  if (!url || !publishableKey) throw new Error('Sign-in is unavailable.');
  let inMemorySession = session ? JSON.stringify(session) : null;
  return createClient(url, publishableKey, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey,
      storage: {
        getItem: key => key === verifier ? sessionStorage.getItem(key) : key === storageKey ? inMemorySession : null,
        setItem: (key, value) => {
          if (key === verifier) sessionStorage.setItem(key, value);
          if (key === storageKey) inMemorySession = value;
        },
        removeItem: key => {
          if (key === verifier) sessionStorage.removeItem(key);
          if (key === storageKey) inMemorySession = null;
        },
      },
    },
  });
}

async function redeem(client: SupabaseClient, callback: URL, link?: PendingLink) {
  if (link) {
    const { data, error } = await client.auth.getUser();
    if (error || data.user?.id !== link.ownerId) throw new Error('Sign back into the original Couples2Do account and try again.');
    if (callback.searchParams.get('error_code') === 'identity_already_exists') {
      throw new Error('That provider account is already linked to a Couples2Do account. Choose a different account.');
    }
  }
  const code = callback.searchParams.get('code');
  if (!code) throw new Error(link ? 'Provider linking was cancelled or could not be completed.' : 'Sign-in was cancelled or the provider is unavailable.');
  const { data, error } = await oauthClient().auth.exchangeCodeForSession(code);
  if (error || !data.session) throw new Error('Could not finish provider sign-in. Please try again.');
  if (link && (data.session.user.id !== link.ownerId ||
    !data.session.user.identities?.some(identity => identity.provider === link.provider))) {
    throw new Error('Could not verify the provider link on your original account.');
  }
  const { error: sessionError } = await client.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (sessionError) throw new Error('Could not start your Couples2Do session.');
}

export async function startSocialSignIn(client: SupabaseClient, provider: SocialProvider) {
  await beginOAuth(client, provider);
}

export async function linkSocialIdentity(client: SupabaseClient, provider: SocialProvider) {
  const { data, error } = await client.auth.getSession();
  if (error || !data.session) throw new Error('Sign in to Couples2Do before linking a provider.');
  await beginOAuth(client, provider, data.session);
}

async function beginOAuth(client: SupabaseClient, provider: SocialProvider, session?: Session) {
  if (!canUseSocialSignIn()) throw new Error('Open the secure web app or Chrome extension to continue.');
  const identity = location.protocol === 'chrome-extension:' ? extensionIdentity() : undefined;
  const webReturn = new URL(location.href);
  webReturn.hash = '';
  webReturn.search = '?social=callback';
  const redirect = new URL(identity ? identity.getRedirectURL('oauth') : webReturn);
  const auth = oauthClient(session).auth;
  const credentials = { provider, options: {
    redirectTo: redirect.href,
    scopes: provider === 'azure' ? 'email' : undefined,
    skipBrowserRedirect: true,
  } };
  const link = session ? { ownerId: session.user.id, provider } : undefined;
  const { data, error } = link ? await auth.linkIdentity(credentials) : await auth.signInWithOAuth(credentials);
  if (error || !data.url) {
    sessionStorage.removeItem(verifier);
    throw new Error(link
      ? 'Provider linking is unavailable. Check that the provider and manual identity linking are enabled.'
      : 'Provider sign-in is unavailable.');
  }
  if (!identity) {
    sessionStorage.setItem(returnQuery, location.search);
    if (link) sessionStorage.setItem(pendingLinkKey, JSON.stringify(link));
    else sessionStorage.removeItem(pendingLinkKey);
    location.assign(data.url);
    return;
  }
  try {
    const returned = await identity.launchWebAuthFlow({ url: data.url, interactive: true });
    if (!returned) throw new Error('Sign-in was cancelled.');
    const callback = new URL(returned);
    if (callback.origin !== redirect.origin || callback.pathname !== redirect.pathname) {
      throw new Error('Unexpected sign-in return address.');
    }
    await redeem(client, callback, link);
  } finally {
    sessionStorage.removeItem(verifier);
  }
}

let webCompletion: { linking: boolean; result: Promise<void> } | undefined;
export function finishSocialSignIn(client: SupabaseClient) {
  if (webCompletion) return webCompletion;
  const callback = new URL(location.href);
  if (callback.searchParams.get('social') !== 'callback') return;
  const linkStored = sessionStorage.getItem(pendingLinkKey);
  const link: PendingLink | undefined = linkStored ? JSON.parse(linkStored) : undefined;
  sessionStorage.removeItem(pendingLinkKey);
  const clean = new URL(callback);
  clean.search = sessionStorage.getItem(returnQuery) || '';
  sessionStorage.removeItem(returnQuery);
  clean.hash = '';
  history.replaceState(history.state, '', clean.href);
  webCompletion = {
    linking: Boolean(link),
    result: redeem(client, callback, link).finally(() => sessionStorage.removeItem(verifier)),
  };
  return webCompletion;
}
