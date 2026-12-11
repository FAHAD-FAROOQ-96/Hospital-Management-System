import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { bedChangeSchema, careManagers } from '@/lib/care';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function POST(request: Request) {
  const { denied } = await authorizeRoleApi(...careManagers);
  if (denied) return denied;
  const parsed = bedChangeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter valid ward or bed details.' }, { status: 400 });
  const input = parsed.data;
  try {
    if (input.action === 'ward') return NextResponse.json(await prisma.careWard.create({ data: { name: input.name, kind: input.kind } }), { status: 201 });
    if (input.action === 'bed') return NextResponse.json(await prisma.careBed.create({ data: { wardId: input.wardId, label: input.label } }), { status: 201 });
    const result = await prisma.$transaction(async tx => {
      const bed = await tx.careBed.findUnique({ where: { id: input.bedId }, include: { occupancy: true } });
      if (!bed) throw new OutpatientError('Bed not found.', 404);
      if (bed.occupancy && !input.enabled) throw new OutpatientError('Transfer or discharge the patient before taking this bed out of service.');
      return tx.careBed.update({ where: { id: input.bedId }, data: { enabled: input.enabled } });
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'This ward or bed label already exists.' }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return NextResponse.json({ error: 'Ward not found.' }, { status: 404 });
    }
    return outpatientErrorResponse(error);
  }
}
