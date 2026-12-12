import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { prescriptionReaderRoles, prescriptionReadScope } from '@/lib/record-access';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';

type Context = { params: Promise<{ prescriptionId: string }> };
const idSchema = z.coerce.number().int().positive().max(2147483647);
const addendum = z.object({ reason: z.string().trim().min(1).max(1000), content: z.string().trim().min(1).max(8000), requestKey: z.uuid() });
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(_: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi(...prescriptionReaderRoles);
  if (denied) return denied;
  const id = idSchema.safeParse((await params).prescriptionId);
  if (!id.success) return NextResponse.json({ error: 'Invalid prescription.' }, { status: 400 });
  const row = await prisma.prescription.findFirst({ where: { id: id.data, ...prescriptionReadScope(user) },
    select: { doctor: { select: { userId: true } }, addenda: { orderBy: { id: 'asc' } } } });
  if (!row) return NextResponse.json({ error: 'Prescription not found.' }, { status: 404 });
  return NextResponse.json({ canSign: user.role === 'DOCTOR' && row.doctor.userId === user.id, addenda: row.addenda }, privateResponse);
}

export async function POST(request: Request, { params }: Context) {
  const { denied, user } = await authorizeRoleApi('DOCTOR');
  if (denied) return denied;
  const id = idSchema.safeParse((await params).prescriptionId);
  const body = addendum.safeParse(await request.json().catch(() => null));
  if (!id.success || !body.success) return NextResponse.json({ error: 'Enter the revision and a reason.' }, { status: 400 });
  try {
    const result = await prisma.$transaction(async tx => {
      const prescriptionId = id.data;
      if (!await tx.prescription.findFirst({ where: { id: prescriptionId, doctor: { userId: user.id } }, select: { id: true } })) {
        throw new OutpatientError('Prescription not found.', 404);
      }
      const previous = await tx.prescriptionAddendum.findUnique({ where: { requestKey: body.data.requestKey } });
      if (previous) {
        if (previous.prescriptionId !== prescriptionId || previous.signedBy !== user.id || previous.reason !== body.data.reason || previous.content !== body.data.content) {
          throw new OutpatientError('This signing request key was already used.');
        }
        return previous;
      }
      return tx.prescriptionAddendum.create({ data: { ...body.data, prescriptionId, signedBy: user.id, signerName: user.name } });
    });
    return NextResponse.json(result, { ...privateResponse, status: 201 });
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}
