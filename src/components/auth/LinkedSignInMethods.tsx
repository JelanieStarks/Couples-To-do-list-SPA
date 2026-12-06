import { useEffect, useState } from 'react';
import { canUseSocialSignIn, linkSocialIdentity, socialProviders, type SocialProvider } from '../../data/socialSignIn';
import { getSupabaseClient } from '../../utils/supabaseClient';

export function LinkedSignInMethods() {
  const client = getSupabaseClient();
  const supported = canUseSocialSignIn();
  const [linked, setLinked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!client || !supported) return;
    let active = true;
    void client.auth.getUserIdentities().then(({ data, error }) => {
      if (!active) return;
      if (error || !data) setFeedback({ ok: false, message: 'Could not load your sign-in methods.' });
      else setLinked(data.identities.map(identity => identity.provider));
    });
    return () => { active = false; };
  }, [client, supported]);

  async function link(provider: SocialProvider, label: string) {
    if (!client || busy) return;
    setBusy(provider);
    setFeedback(null);
    try {
      await linkSocialIdentity(client, provider);
      if (location.protocol === 'chrome-extension:') {
        setLinked(previous => [...(previous ?? []), provider]);
        setFeedback({ ok: true, message: label + ' is ready to use for sign-in.' });
      }
    } catch (error) {
      setFeedback({ ok: false, message: error instanceof Error ? error.message : 'Could not link the account.' });
    } finally {
      setBusy(null);
    }
  }

  return <section className="neon-hype-panel rainbow-crunch-border space-y-3 p-4" aria-label="Sign-in methods">
    <h3 className="text-sm font-semibold">Sign-in methods</h3>
    <p className="text-xs">Link a provider you want to use for everyday sign-in. It opens the same account and household.</p>
    {supported ? <ul className="space-y-2">
      {socialProviders.map(({ id, label }) => <li key={id} className="flex items-center justify-between gap-2">
        <span>{label}</span>
        {linked?.includes(id) ? <span className="text-xs text-emerald-300">Linked</span> :
          <button type="button" className="neon-action-button" data-size="sm" data-variant="outline"
            disabled={busy !== null || linked === null} onClick={() => void link(id, label)}>
            {busy === id ? 'Linking…' : 'Link ' + label}
          </button>}
      </li>)}
    </ul> : <p className="text-xs">Open the hosted web app or Chrome extension to link a provider.</p>}
    {feedback && <p role={feedback.ok ? 'status' : 'alert'}>{feedback.message}</p>}
  </section>;
}
