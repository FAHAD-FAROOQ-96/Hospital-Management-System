import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { careManagers } from '@/lib/care';
import prisma from '@/lib/dbConnect';
import { activePatient, canonicalPatientId } from '@/modules/patient/canonical-patient';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...careManagers, 'RECEPTIONIST', 'NURSE');
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  const q = query.get('q')?.trim().slice(0, 100) ?? '';
  const id = Number((query.get('id') ?? q).replace(/^PAT-/i, ''));
  const exact = Number.isSafeInteger(id) && id > 0;
  if (!q && !exact) return NextResponse.json([]);
  const current = exact ? await canonicalPatientId(prisma, id) : null;
  const search = query.has('id') && exact ? { id: current ?? 0 } : { OR: [
    ...(current ? [{ id: current }] : []),
    ...(q ? [{ phone: { contains: q } }, { AND: q.split(/\s+/).map(word => ({ OR: [
      { firstName: { contains: word } }, { lastName: { contains: word } },
    ] })) }] : []),
  ] };
  return NextResponse.json(await prisma.patient.findMany({ where: { ...activePatient, ...search },
    select: { id: true, firstName: true, lastName: true }, orderBy: { id: 'desc' }, take: 20 }));
}
