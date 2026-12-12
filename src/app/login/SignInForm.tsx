'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signIn } from '@/lib/auth-client';
import { workspacePath } from '@/lib/workspace-links';

export default function SignInForm({ registrationOpen }: { registrationOpen: boolean }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      const result = await signIn.email({ email: String(data.get('email')), password: String(data.get('password')) });
      if (result.error || !result.data?.user) {
        setError(result.error?.message || 'Check your email address and password.');
        return;
      }
      router.push(workspacePath(result.data.user.role));
      router.refresh();
    } catch {
      setError('Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="hms-auth-form" onSubmit={submit}>
    <label htmlFor="email-address">Email address</label>
    <input id="email-address" name="email" type="email" autoComplete="username" placeholder="you@example.com" required />
    <div className="hms-form-row"><label htmlFor="password">Password</label><Link href="/reset-password">Forgot password?</Link></div>
    <div className="hms-password">
      <input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
      <button type="button" onClick={() => setVisible(value => !value)} aria-pressed={visible}>{visible ? 'Hide' : 'Show'} password</button>
    </div>
    {error && <p className="hms-form-error" role="alert">{error}</p>}
    <button type="submit" className="hms-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    {registrationOpen && <p>New to the patient portal? <Link href="/signup">Create an account</Link></p>}
  </form>;
}
