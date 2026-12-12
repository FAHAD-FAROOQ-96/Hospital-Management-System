import Link from 'next/link';
import Brand from '@/components/workspace/Brand';
import LogoutButton from '@/components/LogoutButton';
import { getSession } from '@/lib/server-auth';
import { localFacility } from '@/lib/facility-config';
import { workspacePath } from '@/lib/workspace-links';

export default async function HomePage() {
  const session = await getSession();
  const role = session?.user.role;
  const staff = role && role !== 'PATIENT' && role !== 'user';
  return <main className="hms-home">
    <header><Brand /><Link href={session ? workspacePath(role) : '/login'} className="hms-text-link">{session ? 'Open workspace' : 'Sign in'} <span aria-hidden="true">↗</span></Link></header>
    <div className="hms-home-grid">
      <section>
        <p className="hms-kicker">{localFacility().name}</p>
        <h1>Hospital<br />Management<br />System</h1>
        <p className="hms-home-description">Appointments, clinical records, and hospital operations in one place.</p>
        {session ? <><div className="hms-home-actions"><Link className="hms-primary" href={workspacePath(role)}>Open workspace <span aria-hidden="true">↗</span></Link><LogoutButton className="hms-signout" /></div>
          {staff && <nav className="hms-home-links" aria-label="Staff links"><Link href="/facilities">Facilities</Link><Link href="/operations/roster">Staff roster</Link><Link href="/operations/incidents">Report an incident</Link>{role === 'NURSE' && <Link href="/outpatient/vitals">Outpatient vitals</Link>}</nav>}</> :
          <div className="hms-home-actions"><Link href="/login" className="hms-primary">Sign in <span aria-hidden="true">↗</span></Link>
          {process.env.HMS_DEMO_MODE !== '1' && <Link href="/signup" className="hms-text-link">Create an account</Link>}</div>}
      </section>
      <div className="hms-home-photo" role="img" aria-label="Sunlit hospital corridor" />
    </div>
  </main>;
}
