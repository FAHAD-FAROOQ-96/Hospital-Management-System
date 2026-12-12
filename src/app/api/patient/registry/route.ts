import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';
import { hospitalDate } from '@/modules/appointment/calendar';
import { normalizeCnic } from '@/modules/patient/patient-identity';
import { activePatient, canonicalPatientId } from '@/modules/patient/canonical-patient';

const demographics = z.object({
  firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(3).max(32), gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  cnic: z.string().trim().max(32).refine(value => !value || normalizeCnic(value) !== null),
  location: z.string().trim().max(200),
  dateOfBirth: z.union([z.literal(''), z.iso.date()]).refine(value => value <= hospitalDate()),
});

export async function GET(request: Request) {
  const { denied } = await authorizeRoleApi(...bookingRoles);
  if (denied) return denied;
  const query = new URL(request.url).searchParams;
  const id = query.get('id');
  if (id !== null) {
    const number = Number(id);
    if (!Number.isSafeInteger(number) || number < 1) return NextResponse.json({ error: 'Invalid patient.' }, { status: 400 });
    const current = await canonicalPatientId(prisma, number);
    const patient = current && await prisma.patient.findUnique({ where: { id: current, ...activePatient }, include: {
      appointments: { take: 1, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { age: true } },
    } });
    return patient ? NextResponse.json({ ...patient, ...(patient.id !== number ? { mergedFrom: number } : {}) }) : NextResponse.json({ error: 'Patient not found.' }, { status: 404 });
  }
  const q = query.get('q')?.trim().slice(0, 120) ?? '';
  const number = Number(q.replace(/^PAT-/i, ''));
  const tokens = q.split(/\s+/);
  const current = Number.isSafeInteger(number) && number > 0 ? await canonicalPatientId(prisma, number) : null;
  const where = { ...activePatient, ...(q ? { OR: [
    { AND: tokens.map(token => ({ OR: [{ firstName: { contains: token } }, { lastName: { contains: token } }] })) },
    { phone: { contains: q } }, { cnic: { equals: normalizeCnic(q) ?? q } },
    ...(current ? [{ id: current }] : []),
  ] } : {}) };
  const page = Math.min(100_000, Math.max(1, Number.parseInt(query.get('page') ?? '1', 10) || 1));
  const patients = await prisma.patient.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * 25, take: 26, omit: { cnic: true } });
  return NextResponse.json({ patients: patients.slice(0, 25), hasMore: patients.length > 25 });
}

async function save(request: Request, edit: boolean) {
  const { denied } = await authorizeRoleApi(...bookingRoles);
  if (denied) return denied;
  const parsed = demographics.extend({ id: z.number().int().positive().optional() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success || (edit && !parsed.data.id)) return NextResponse.json({ error: 'Enter valid patient details.' }, { status: 400 });
  const { id, dateOfBirth, cnic, ...demographicData } = parsed.data;
  const data = { ...demographicData, cnic: normalizeCnic(cnic), dateOfBirth: dateOfBirth ? new Date(dateOfBirth + 'T00:00:00.000Z') : null };
  try {
    const patient = edit ? await prisma.patient.update({ where: { id, ...activePatient }, data }) : await prisma.patient.create({ data });
    return NextResponse.json(patient, { status: edit ? 200 : 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'This CNIC belongs to another patient. Search the registry for the existing record.' }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Patient not found.' }, { status: 404 });
    }
    throw error;
  }
}

export const POST = (request: Request) => save(request, false);
export const PATCH = (request: Request) => save(request, true);
