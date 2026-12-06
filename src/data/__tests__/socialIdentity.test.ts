import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const { exchange } = vi.hoisted(() => ({ exchange: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { exchangeCodeForSession: exchange } }),
}));
vi.mock('../../utils/supabaseClient', () => ({
  getSupabaseEnv: () => ({ url: 'https://example.supabase.co', publishableKey: 'public-test-key' }),
}));

async function callback(currentId: string, returnedId: string) {
  vi.resetModules();
  window.history.replaceState(null, '', '/?social=callback&code=one-time-code');
  sessionStorage.setItem('couples-social-oauth-pending-link', JSON.stringify({ ownerId: 'original', provider: 'google' }));
  exchange.mockResolvedValue({ data: { session: {
    user: { id: returnedId, identities: [{ provider: 'google' }] },
    access_token: 'test-access', refresh_token: 'test-refresh',
  } } });
  const setSession = vi.fn().mockResolvedValue({ error: null });
  const client = { auth: { getUser: async () => ({ data: { user: { id: currentId } } }), setSession } };
  const { finishSocialSignIn } = await import('../socialSignIn');
  return { result: finishSocialSignIn(client as unknown as SupabaseClient)?.result, setSession };
}

afterEach(() => {
  sessionStorage.clear();
  exchange.mockReset();
  window.history.replaceState(null, '', '/');
});

describe('social identity linking callback', () => {
  it('keeps the existing account and clears callback parameters', async () => {
    const { result, setSession } = await callback('original', 'original');
    await result;
    expect(setSession).toHaveBeenCalledWith({ access_token: 'test-access', refresh_token: 'test-refresh' });
    expect(location.search).toBe('');
  });

  it('rejects the callback if the active account has changed', async () => {
    const { result, setSession } = await callback('different', 'original');
    await expect(result).rejects.toThrow('original Couples2Do account');
    expect(exchange).not.toHaveBeenCalled();
    expect(setSession).not.toHaveBeenCalled();
  });

  it('never installs a session for a different returned account', async () => {
    const { result, setSession } = await callback('original', 'different');
    await expect(result).rejects.toThrow('verify the provider link');
    expect(setSession).not.toHaveBeenCalled();
  });
});
