import Brand from '@/components/workspace/Brand';
import SignupForm from './SignupForm';

export const dynamic = 'force-dynamic';

export default function SignupPage() {
  return <main className="hms-auth">
    <section className="hms-auth-content">
      <Brand />
      <div className="hms-auth-inner">
        <p className="hms-kicker">Patient portal</p>
        <h1>Create an account</h1>
        <SignupForm demo={process.env.HMS_DEMO_MODE === '1'} />
      </div>
    </section>
    <aside className="hms-auth-photo" aria-label="Hospital corridor"><div><p>Hospital Management System</p></div></aside>
  </main>;
}
