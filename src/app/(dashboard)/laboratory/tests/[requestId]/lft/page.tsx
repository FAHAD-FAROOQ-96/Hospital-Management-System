import { redirect } from 'next/navigation';

export default async function LegacyResultPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  redirect(`/lab/requests/${encodeURIComponent(requestId)}`);
}