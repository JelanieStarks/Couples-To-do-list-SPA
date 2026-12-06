import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

function oauthClient() {
  const { url, publishableKey } = getSupabaseEnv();
  if (!url || !publishableKey) throw new Error('Sign-in is unavailable.');
  return createClient(url, publishableKey, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey,
      storage: {
        getItem: key => key === verifier ? sessionStorage.getItem(key) : null,
        setItem: (key, value) => { if (key === verifier) sessionStorage.setItem(key, value); },
        removeItem: key => { if (key === verifier) sessionStorage.removeItem(key); },
      },
    },
  });
}

async function redeem(client: SupabaseClient, callback: URL) {
  const code = callback.searchParams.get('code');
  if (!code) throw new Error('Sign-in was cancelled or the provider is unavailable.');
  const { data, error } = await oauthClient().auth.exchangeCodeForSession(code);
  if (error || !data.session) throw new Error('Could not finish provider sign-in. Please try again.');
  const { error: sessionError } = await client.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (sessionError) throw new Error('Could not start your Couples2Do session.');
}

export async function startSocialSignIn(client: SupabaseClient, provider: SocialProvider) {
  if (!canUseSocialSignIn()) throw new Error('Open the secure web app or Chrome extension to continue.');
  const identity = location.protocol === 'chrome-extension:' ? extensionIdentity() : undefined;
  const webReturn = new URL(location.href);
  webReturn.hash = '';
  webReturn.search = '?social=callback';
  const redirect = new URL(identity ? identity.getRedirectURL('oauth') : webReturn);
  const { data, error } = await oauthClient().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: redirect.href,
      scopes: provider === 'azure' ? 'email' : undefined,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) throw new Error('Provider sign-in is unavailable.');
  if (!identity) {
    sessionStorage.setItem(returnQuery, location.search);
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
    await redeem(client, callback);
  } finally {
    sessionStorage.removeItem(verifier);
  }
}

let webCompletion: Promise<void> | undefined;
export function finishSocialSignIn(client: SupabaseClient): Promise<void> | undefined {
  if (webCompletion) return webCompletion;
  const callback = new URL(location.href);
  if (callback.searchParams.get('social') !== 'callback') return;
  const clean = new URL(callback);
  clean.search = sessionStorage.getItem(returnQuery) || '';
  sessionStorage.removeItem(returnQuery);
  clean.hash = '';
  history.replaceState(history.state, '', clean.href);
  webCompletion = redeem(client, callback).finally(() => sessionStorage.removeItem(verifier));
  return webCompletion;
}
