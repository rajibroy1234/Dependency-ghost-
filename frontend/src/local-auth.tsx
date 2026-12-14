import { useMemo, useState, type FormEvent } from 'react';

type LocalAccount = { email: string; salt: string; digest: string; created_at: string };

const ACCOUNT_KEY = 'dg-local-account';

function readLocalAccount(): LocalAccount | null {
  try {
    const account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null') as LocalAccount | null;
    return account && typeof account.email === 'string' && typeof account.salt === 'string' && typeof account.digest === 'string'
      ? account
      : null;
  } catch {
    return null;
  }
}

async function passwordDigest(password: string, encodedSalt: string): Promise<string> {
  const salt = Uint8Array.from(atob(encodedSalt), (character) => character.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function newSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

export function LocalAuth({ onLogin }: { onLogin: (email: string) => void }) {
  const account = useMemo(readLocalAccount, []);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for the local password.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (account) {
        if (account.email !== normalizedEmail) {
          setError(`This phone already has a local profile for ${account.email}. Sign in with that email.`);
          return;
        }
        const submittedDigest = await passwordDigest(password, account.salt);
        if (submittedDigest !== account.digest) {
          setError('Password did not match the local profile.');
          return;
        }
      } else {
        const salt = newSalt();
        const digest = await passwordDigest(password, salt);
        localStorage.setItem(ACCOUNT_KEY, JSON.stringify({
          email: normalizedEmail,
          salt,
          digest,
          created_at: new Date().toISOString(),
        } satisfies LocalAccount));
      }
      onLogin(normalizedEmail);
    } catch {
      setError('Could not verify the local profile on this device. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="local-auth-wrap">
      <section className="local-auth-card" aria-labelledby="local-auth-title">
        <div className="brand">
          <div className="brand-mark"><span>◌</span><i /></div>
          <div className="brand-text"><b>DEPENDENCY</b><small>GHOST</small></div>
        </div>
        <div className="eyebrow">{account ? 'LOCAL SIGN IN' : 'CREATE LOCAL PROFILE'}</div>
        <h1 id="local-auth-title">{account ? 'Welcome back' : 'Sign in to your workspace'}<span>.</span></h1>
        <p>{account ? 'Your profile and sessions are stored on this phone.' : 'Create a phone-local profile with your email and a password.'}</p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="local-email">EMAIL</label>
          <input id="local-email" className="settings-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
          <label className="field-label" htmlFor="local-password">LOCAL PASSWORD</label>
          <input id="local-password" className="settings-input" type="password" autoComplete={account ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required />
          <button className="button primary wide" type="submit" disabled={busy}>{busy ? 'Checking…' : account ? 'Sign in' : 'Create profile & continue'} <span>→</span></button>
        </form>
        {error && <p className="small-note local-auth-error" role="alert">{error}</p>}
        <p className="small-note">This is a local profile, not a hosted account. No email is sent or verified; the email and salted password hash stay in this app on this device. Website inspection itself needs internet.</p>
      </section>
    </main>
  );
}
