import { useEffect, useState } from 'react';
import { getSupabaseClient } from '../../utils/supabaseClient';

export function AssistantConsent({ id }) {
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const oauth = getSupabaseClient()?.auth.oauth;
  useEffect(() => {
    let active = true;
    async function load() {
      if (!oauth) throw new Error('Account sign-in must be enabled.');
      const { data, error } = await oauth.getAuthorizationDetails(id);
      if (error) throw error;
      if (!active) return;
      if (data.redirect_url) location.assign(data.redirect_url);
      else setDetails(data);
    }
    load().catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [id, oauth]);

  async function decide(allow) {
    setBusy(true);
    setError('');
    try {
      const result = allow ? await oauth.approveAuthorization(id) : await oauth.denyAuthorization(id);
      if (result.error) throw result.error;
      if (result.data?.redirect_url) location.assign(result.data.redirect_url);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return <section className="max-w-lg mx-auto space-y-4 p-6">
    <h1 className="text-2xl font-bold">Connect to Couples2Do</h1>
    {error && <p role="alert">{error}</p>}
    {details ? <>
      <p>{details.client.name} is requesting access to your account, including shared tasks and Life Meeting notes.</p>
      <p>Return address: {details.redirect_uri}</p>
      <p>Requested scopes: {details.scope}</p>
      <button disabled={busy} onClick={() => decide(true)}>Allow access</button>{' · '}
      <button disabled={busy} onClick={() => decide(false)}>Decline</button>
    </> : !error && <p>Loading account request…</p>}
  </section>;
}
