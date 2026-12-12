import { requireDoctor } from '@/lib/server-auth';
import TransferDesk from './TransferDesk';

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ stayId?: string }> }) {
  await requireDoctor();
  const stayId = (await searchParams).stayId;
  return <TransferDesk key={stayId ?? 'all'} stayId={stayId} />;
}
