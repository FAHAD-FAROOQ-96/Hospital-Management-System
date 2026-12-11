import { NextResponse } from 'next/server';
import { authorizeRoleApi } from '@/lib/server-auth';
import { careManagers } from '@/lib/care';
import prisma from '@/lib/dbConnect';

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...careManagers, 'RECEPTIONIST', 'NURSE');
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  const q = query.get('q')?.trim().slice(0, 100) ?? '';
  const id = Number((query.get('id') ?? q).replace(/^PAT-/i, ''));
  const exact = Number.isSafeInteger(id) && id > 0;
  if (!q && !exact) return NextResponse.json([]);
  return NextResponse.json(await prisma.patient.findMany({ where: query.has('id') && exact ? { id } : { OR: [
    ...(exact ? [{ id }] : []), { phone: { contains: q } },
    { AND: q.split(/\s+/).map(word => ({ OR: [{ firstName: { contains: word } }, { lastName: { contains: word } }] })) },
  ] }, select: { id: true, firstName: true, lastName: true }, orderBy: { id: 'desc' }, take: 20 }));
}
