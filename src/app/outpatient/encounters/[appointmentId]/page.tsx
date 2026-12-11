import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/server-auth';
import { clinicalRoles, readClinical } from '@/lib/outpatient-clinical';
import { OutpatientError } from '@/lib/outpatient-errors';
import ClinicalEncounter from './ClinicalEncounter';

export default async function OutpatientEncounterPage({ params }: { params: Promise<{ appointmentId: string }> }) {
  const { user } = await requireRole(...clinicalRoles);
  const id = Number((await params).appointmentId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const data = await readClinical(user, id).catch(error => {
    if (error instanceof OutpatientError && error.status === 404) notFound();
    throw error;
  });
  // Only access-checked data is serialized into the browser.
  return <ClinicalEncounter key={id} actorId={user.id} nursing={user.role === 'NURSE'} initialData={data} />;
}
