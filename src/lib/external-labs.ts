import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { recordSpecimen, specimenIdentifier } from '@/lib/lab-specimen';

type Actor = { id: string; name: string; role?: string | null };
const id = z.number().int().positive();
const reference = z.string().trim().min(1).max(120);

export const externalLabChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('partner'), id: id.optional(), name: reference, contact: z.string().trim().max(180), active: z.boolean() }),
  z.object({ action: z.literal('refer'), id, partnerId: id, reference, note: z.string().trim().max(2000).optional() }),
  z.object({ action: z.literal('dispatch'), id, identifier: specimenIdentifier.optional() }),
  z.object({ action: z.enum(['release', 'cancel']), id }),
  z.object({ action: z.literal('receive'), id, reportReference: reference, resultText: z.string().trim().min(1).max(16000) }),
]);

export async function readExternalLabs(id?: number) {
  const [partners, orders, eligible] = await Promise.all([
    prisma.externalLabPartner.findMany({ orderBy: { name: 'asc' } }),
    prisma.externalLabOrder.findMany({ where: { labTestRequestId: id }, orderBy: { labTestRequestId: 'desc' }, take: id ? 1 : 80,
      include: { request: { select: { id: true, testName: true, patient: { select: { firstName: true, lastName: true } }, status: true,
        specimen: { select: { identifier: true } } } }, events: { orderBy: { id: 'asc' } } } }),
    prisma.labTestRequest.findMany({ where: { id, status: { in: ['PENDING', 'SAMPLE_COLLECTED'] }, referral: null, result: null, results: { none: {} } },
      select: { id: true, testName: true, patient: { select: { firstName: true, lastName: true } }, status: true }, orderBy: { id: 'desc' }, take: id ? 1 : 80 }),
  ]);
  return { partners, orders, eligible };
}

export async function changeExternalLab(actor: Actor, input: z.infer<typeof externalLabChange>) {
  try {
    return await prisma.$transaction(async tx => {
      if (input.action === 'partner') {
        if (!['ADMIN', 'SUPER_ADMIN'].includes(actor.role ?? '')) throw new OutpatientError('Only administrators manage lab partners.', 403);
        const data = { name: input.name, contact: input.contact || null, active: input.active };
        if (!input.id) return tx.externalLabPartner.create({ data });
        const result = await tx.externalLabPartner.updateMany({ where: { id: input.id }, data });
        if (!result.count) throw new OutpatientError('External lab partner not found.', 404);
        return { id: input.id };
      }
      const event = { actorId: actor.id, actorName: actor.name, action: input.action.toUpperCase() };
      if (input.action === 'refer') {
        const order = await tx.labTestRequest.findUnique({ where: { id: input.id }, include: { referral: true, result: true, results: { take: 1 } } });
        if (!order) throw new OutpatientError('Lab request not found.', 404);
        if (!['PENDING', 'SAMPLE_COLLECTED'].includes(order.status) || order.referral || order.result || order.results.length) throw new OutpatientError('Only an unprocessed lab request can be referred.');
        const partner = await tx.externalLabPartner.findFirst({ where: { id: input.partnerId, active: true } });
        if (!partner) throw new OutpatientError('Choose an active lab partner.');
        return tx.externalLabOrder.create({ data: { labTestRequestId: input.id, partnerId: partner.id, partnerName: partner.name, reference: input.reference, note: input.note, events: { create: event } } });
      }
      const order = await tx.externalLabOrder.findUnique({ where: { labTestRequestId: input.id }, include: { request: true } });
      if (!order) throw new OutpatientError('External lab order not found.', 404);
      const data: Prisma.ExternalLabOrderUncheckedUpdateInput = {};
      switch (input.action) {
        case 'dispatch':
          if (order.status !== 'REFERRED') throw new OutpatientError('This referral is no longer awaiting dispatch.');
          await recordSpecimen(tx, input.id, actor.id, input.identifier);
          data.status = 'SENT'; data.sentAt = new Date();
          await tx.labTestRequest.update({ where: { id: input.id }, data: { status: 'IN_PROGRESS' } });
          break;
        case 'receive':
          if (!['SENT', 'RECEIVED'].includes(order.status)) throw new OutpatientError('Only dispatched, unreleased reports can be recorded or corrected.');
          data.status = 'RECEIVED'; data.receivedAt = order.receivedAt ?? new Date(); data.resultText = input.resultText; data.reportReference = input.reportReference;
          break;
        case 'release': {
          if (order.status !== 'RECEIVED' || !order.resultText || !order.reportReference) throw new OutpatientError('Record the external report before release.');
          const date = new Date();
          await tx.labTestRequest.update({ where: { id: input.id }, data: { status: 'COMPLETED', completedAt: date, resultDate: date, releasedById: actor.id,
            textResult: order.resultText, resultNotes: `External laboratory: ${order.partnerName} · Report ${order.reportReference}`,
            releasedReport: JSON.stringify({ name: order.request.testName, rows: [] }) } });
          data.status = 'RELEASED';
          break;
        }
        case 'cancel':
          if (order.status !== 'REFERRED') throw new OutpatientError('Only a referral awaiting dispatch can be cancelled.');
          data.status = 'CANCELLED';
          break;
      }
      return tx.externalLabOrder.update({ where: { labTestRequestId: input.id }, data: { ...data, events: { create: event } } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new OutpatientError('This partner name or referral reference already exists.');
    throw error;
  }
}
