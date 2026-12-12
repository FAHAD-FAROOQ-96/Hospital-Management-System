import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { icuClinicalRoles, readIcu } from '@/lib/icu';
import { OutpatientError } from '@/lib/outpatient-errors';
import IcuChart from './IcuChart';

export default async function IcuChartPage({ params, searchParams }: {
  params: Promise<{ stayId: string }>; searchParams: Promise<{ episodeId?: string; page?: string }>;
}) {
  const { user } = await requireRole(...icuClinicalRoles);
  const id = Number((await params).stayId);
  const query = await searchParams;
  const selected = query.episodeId === undefined ? undefined : Number(query.episodeId);
  const page = Number(query.page ?? '1');
  if (!Number.isSafeInteger(id) || id < 1 || (selected !== undefined && (!Number.isSafeInteger(selected) || selected < 1)) ||
      !Number.isSafeInteger(page) || page < 1 || page > 100000) notFound();
  const data = await readIcu(id, user, selected, page).catch(error => {
    if (error instanceof OutpatientError && error.status === 404) notFound();
    throw error;
  });
  return <IcuChart key={`${id}:${selected ?? ''}:${page}`} id={id} selected={selected} page={page} doctor={user.role === 'DOCTOR'} initial={data} />;
}
