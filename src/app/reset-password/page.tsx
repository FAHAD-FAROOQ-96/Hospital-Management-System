import ResetForm from './ResetForm';
import { accountMailer } from '@/lib/account-mail';

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  return <ResetForm token={typeof token === 'string' ? token : undefined} expired={Boolean(error)} available={!!accountMailer()} />;
}
