import Brand from '@/components/workspace/Brand';
import { localFacility } from '@/lib/facility-config';
import SignInForm from './SignInForm';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  const facility = localFacility();
  return <main className="hms-auth">
    <section className="hms-auth-content">
      <Brand />
      <div className="hms-auth-inner">
        <p className="hms-kicker">{facility.name}</p>
        <h1>Sign in to your account</h1>
        <SignInForm registrationOpen={process.env.HMS_DEMO_MODE !== '1'} />
      </div>
    </section>
    <aside className="hms-auth-photo" aria-label="Hospital corridor"><div><p>Hospital Management System</p></div></aside>
  </main>;
}
