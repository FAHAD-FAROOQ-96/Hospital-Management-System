import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { authorizeRoleApi } from '@/lib/server-auth';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';

const change = z.object({
  kind: z.enum(['medicine', 'test']), id: z.number().int().positive(),
  status: z.enum(['APPROVED', 'REJECTED', 'COMPLETED']), note: z.string().trim().min(1).max(1000),
});

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;
  const { data, success } = change.safeParse(await request.json().catch(() => null));
  if (!success) return NextResponse.json({ error: 'Enter a valid decision and reason.' }, { status: 400 });
  try {
    await prisma.$transaction(async tx => {
      const medicine = data.kind === 'medicine';
      const where = { id: data.id };
      const item = medicine ? await tx.medicineRequest.findUnique({ where }) : await tx.testRequest.findUnique({ where });
      if (!item) throw new OutpatientError('Request not found.', 404);
      if (data.status === item.status) return;
      if (item.status !== (data.status === 'COMPLETED' ? 'APPROVED' : 'PENDING')) {
        throw new OutpatientError('The request has already moved to another stage.');
      }
      if (data.status === 'COMPLETED') {
        const available = 'medicineName' in item ?
          await tx.medicine.findFirst({ where: { medicineName: item.medicineName, deletedAt: null,
            status: { in: ['AVAILABLE', 'LOW_STOCK'] }, batches: { some: { onHand: { gt: 0 }, expiresOn: { gte: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' }).format(new Date()) } } } } }) :
          await tx.test.findFirst({ where: { testName: item.testName, deletedAt: null, status: 'AVAILABLE' } });
        if (!available) throw new OutpatientError('Make the requested item available before recording fulfillment.');
      }
      const expected = { ...where, status: item.status };
      const update = medicine ? await tx.medicineRequest.updateMany({ where: expected, data: { status: data.status } }) :
        await tx.testRequest.updateMany({ where: expected, data: { status: data.status } });
      if (update.count !== 1) throw new OutpatientError('Reload the request before changing its status.');
      await tx.supplyRequestEvent.create({ data: { ...(medicine ? { medicineRequestId: data.id } : { testRequestId: data.id }),
        status: data.status, note: data.note, actorId: user.id, actorName: user.name } });
    });
    return NextResponse.json({ saved: true });
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}
