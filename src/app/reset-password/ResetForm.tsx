'use client';

import Link from 'next/link';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { WorkflowForm, WorkflowStatus, field } from '@/app/(dashboard)/operations/WorkflowForm';
import { input, panel } from '@/app/(dashboard)/operations/ui';

export default function ResetForm({ token, expired, available }: { token?: string; expired: boolean; available: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(expired ? 'This reset link is invalid or expired. Request another link.' : '');
  const [message, setMessage] = useState('');
  async function submit(form: FormData) {
    setBusy(true);
    setError('');
    try {
      const result = token ? await authClient.resetPassword({ token, newPassword: field(form, 'password') }) :
        await authClient.requestPasswordReset({ email: field(form, 'email'), redirectTo: window.location.origin + '/reset-password' });
      if (result.error) throw new Error(token ? 'This link could not reset the password. Check the password or request a new link.' : 'Unable to request a reset right now.');
      setMessage(token ? 'Password reset. Sign in with your new password.' : 'If this email has an eligible account, you will receive a reset link.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Unable to complete the request.');
    } finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-md space-y-4 p-6 text-slate-900">
    <Link href="/login" className="text-blue-700 underline">Return to sign in</Link>
    <section className={panel}>
      <h1 className="text-xl font-semibold">Reset your password</h1>
      <WorkflowStatus error={error} message={message} />
      {!available ? <p>Self-service email is unavailable. Contact your HMS administrator for help.</p>
        : !message && <WorkflowForm busy={busy} title={token ? 'Set new password' : 'Send reset link'} onSubmit={data => void submit(data)}>
          {token ? <label className="block">New password<input className={input} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
            : <label className="block">Email address<input className={input} name="email" type="email" autoComplete="email" required /></label>}
        </WorkflowForm>}
    </section>
  </main>;
}
