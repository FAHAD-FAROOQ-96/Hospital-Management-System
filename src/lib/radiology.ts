import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { assignedAppointments } from '@/lib/record-access';
import { OutpatientError } from '@/lib/outpatient-errors';

export const imagingStaff = ['ADMIN', 'SUPER_ADMIN', 'RADIOLOGY_TECHNICIAN', 'RADIOLOGIST'] as const;
export const imagingReaders = [...imagingStaff, 'DOCTOR'] as const;
type Actor = { id: string; name: string; role?: string | null };
const id = z.number().int().positive();
const narrative = z.string().trim().min(1).max(8000);
const studyUrl = z.url().max(1500).refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
}, 'Enter an HTTPS viewer URL without embedded credentials.');

export const imagingChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('order'), encounter: z.enum(['VISIT', 'INPATIENT']), encounterId: id,
    modality: z.enum(['XRAY', 'ULTRASOUND', 'CT', 'MRI', 'MAMMOGRAPHY', 'OTHER']), study: z.string().trim().min(1).max(140), indication: narrative,
    priority: z.enum(['ROUTINE', 'URGENT', 'STAT']) }),
  z.object({ action: z.literal('schedule'), id, scheduledAt: z.iso.datetime({ offset: true }) }),
  z.object({ action: z.literal('perform'), id, accession: z.string().trim().min(1).max(120), studyUrl: z.union([studyUrl, z.literal('')]).optional() }),
  z.object({ action: z.literal('draft'), id, findings: narrative, impression: narrative }),
  z.object({ action: z.literal('release'), id }),
  z.object({ action: z.literal('price'), id, priceMinor: z.number().int().min(0).max(2147483647) }),
  z.object({ action: z.literal('cancel'), id, note: narrative }),
]);

export async function readImaging(actor: Actor, orderId?: number) {
  const orders = await prisma.imagingOrder.findMany({
    where: { id: orderId, ...(actor.role === 'DOCTOR' ? { doctor: { userId: actor.id } } : {}) }, orderBy: { id: 'desc' }, take: orderId ? 1 : 80,
    include: { doctor: { select: { name: true } }, appointment: { select: { firstName: true, lastName: true } },
      careStay: { select: { patient: { select: { firstName: true, lastName: true } } } },
      ...(orderId && actor.role !== 'DOCTOR' ? { events: { orderBy: { id: 'asc' as const } } } : {}),
    },
  });
  if (orderId && !orders.length) throw new OutpatientError('Imaging order not found.', 404);
  return orders.map(order => actor.role === 'DOCTOR' && order.status !== 'RELEASED' ? {
    ...order, findings: null, impression: null, accession: null, studyUrl: null,
  } : order);
}

export async function changeImaging(actor: Actor, input: z.infer<typeof imagingChange>) {
  const manager = actor.role === 'ADMIN' || actor.role === 'SUPER_ADMIN';
  if (input.action === 'order' ? actor.role !== 'DOCTOR' :
    input.action === 'release' || input.action === 'draft' ? actor.role !== 'RADIOLOGIST' :
      input.action === 'price' ? !manager : !manager && !['RADIOLOGY_TECHNICIAN', 'RADIOLOGIST'].includes(actor.role ?? '')) {
    throw new OutpatientError('This imaging action requires the responsible staff role.', 403);
  }
  try {
    return await prisma.$transaction(async tx => {
      const event = { actorId: actor.id, actorName: actor.name, action: input.action.toUpperCase() };
      if (input.action === 'order') {
        const { encounterId, encounter, modality, study, indication, priority } = input;
        const visit = encounter === 'VISIT' ? await tx.appointment.findFirst({ where: { id: encounterId, AND: [assignedAppointments(actor.id)], status: { notIn: ['CANCELLED', 'NO_SHOW'] }, patientId: { not: null } }, select: { doctorId: true } }) :
          await tx.careStay.findFirst({ where: { id: encounterId, doctor: { userId: actor.id }, status: { in: ['IN_TREATMENT', 'ADMITTED'] } }, select: { doctorId: true } });
        if (!visit?.doctorId) throw new OutpatientError('Assigned active encounter not found.', 404);
        return tx.imagingOrder.create({ data: { ...(encounter === 'VISIT' ? { appointmentId: encounterId } : { careStayId: encounterId }),
          doctorId: visit.doctorId, modality, study, indication, priority, events: { create: event } } });
      }
      const order = await tx.imagingOrder.findUnique({ where: { id: input.id } });
      if (!order) throw new OutpatientError('Imaging order not found.', 404);
      const data: Prisma.ImagingOrderUncheckedUpdateInput = {};
      let note: string | undefined;
      switch (input.action) {
        case 'schedule':
          if (!['ORDERED', 'SCHEDULED'].includes(order.status)) throw new OutpatientError('This study can no longer be scheduled.');
          data.status = 'SCHEDULED'; data.scheduledAt = new Date(input.scheduledAt);
          note = `Scheduled for ${data.scheduledAt.toISOString()}`;
          if (data.scheduledAt <= new Date()) throw new OutpatientError('Choose a future study time.', 400);
          break;
        case 'perform':
          if (!['ORDERED', 'SCHEDULED'].includes(order.status)) throw new OutpatientError('This study has already been performed or cancelled.');
          data.status = 'PERFORMED'; data.performedAt = new Date(); data.accession = input.accession; data.studyUrl = input.studyUrl || null;
          note = `Accession ${input.accession}`;
          break;
        case 'draft':
          if (!['PERFORMED', 'DRAFT'].includes(order.status)) throw new OutpatientError('Only a performed study can be reported. Released reports are locked.');
          data.status = 'DRAFT'; data.findings = input.findings; data.impression = input.impression;
          break;
        case 'release':
          if (order.status !== 'DRAFT' || !order.findings || !order.impression) throw new OutpatientError('Save findings and an impression before releasing a report.');
          data.status = 'RELEASED'; data.releasedAt = new Date(); data.releasedByName = actor.name;
          break;
        case 'price':
          if (order.status === 'CANCELLED' || await tx.invoiceLine.findUnique({ where: { sourceKey: `imaging:${order.id}` } })) throw new OutpatientError('This study can no longer be repriced.');
          data.priceMinor = input.priceMinor;
          break;
        case 'cancel':
          if (!['ORDERED', 'SCHEDULED'].includes(order.status)) throw new OutpatientError('A performed study cannot be cancelled.');
          data.status = 'CANCELLED'; note = input.note;
          break;
      }
      return tx.imagingOrder.update({ where: { id: order.id }, data: { ...data, events: { create: { ...event, note } } } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new OutpatientError('This imaging accession number is already in use.');
    throw error;
  }
}
