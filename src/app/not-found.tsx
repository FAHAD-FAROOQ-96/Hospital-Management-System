import Link from 'next/link';
import Brand from '@/components/workspace/Brand';
import { getSession } from '@/lib/server-auth';
import { workspacePath } from '@/lib/workspace-links';

export default async function NotFound() {
  const session = await getSession();
  return <main className="hms-home hms-status-page">
    <header><Brand /></header>
    <section className="mx-auto max-w-xl py-20">
      <h1 className="text-3xl font-semibold tracking-tight">Page or record unavailable</h1>
      <p className="mt-3 text-sm">Check the link, or return to your workspace to find the page or record.</p>
      <Link href={session ? workspacePath(session.user.role) : '/login'} className="hms-primary mt-5">{session ? 'Return to workspace' : 'Sign in'}</Link>
    </section>
  </main>;
}
