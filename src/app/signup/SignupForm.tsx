'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signUp } from '@/lib/auth-client';

export default function SignupForm({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      const result = await signUp.email({
        name: String(data.get('name')).trim(),
        email: String(data.get('email')).trim().toLowerCase(),
        password: String(data.get('password')),
      });
      if (result.error) {
        setError(result.error.message || 'Could not create your account.');
        return;
      }
      router.replace('/portal');
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="hms-auth-form" onSubmit={submit}>
    {demo && <p id="demo-signup">Use a fictional name and an email ending in <strong>@hms.example.test</strong>.</p>}
    <label htmlFor="name">Full name</label>
    <input id="name" name="name" autoComplete="name" maxLength={100} required />
    <label htmlFor="email">Email address</label>
    <input id="email" name="email" type="email" autoComplete="email" required aria-describedby={demo ? 'demo-signup' : undefined} placeholder={demo ? 'your-name@hms.example.test' : undefined} />
    <label htmlFor="new-password">Password</label>
    <div className="hms-password">
      <input id="new-password" name="password" type={visible ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={128} required />
      <button type="button" onClick={() => setVisible(value => !value)} aria-pressed={visible}>{visible ? 'Hide' : 'Show'} password</button>
    </div>
    {error && <p className="hms-form-error" role="alert">{error}</p>}
    <button type="submit" className="hms-primary" disabled={busy}>{busy ? 'Creating account...' : 'Create account'}</button>
    <p>Already registered? <Link href="/login">Sign in</Link></p>
  </form>;
}
