import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { computeMedicineStatus } from '@/modules/inventory/medicine/medicine.service';
import { doctorScope, type CareActor } from '@/lib/care';
import { OutpatientError } from '@/lib/outpatient-errors';
import { allocationDisplay, reserveBatches } from '@/lib/stock-batches';

export const marReaders = ['DOCTOR', 'NURSE', 'ADMIN', 'SUPER_ADMIN'] as const;
const id = z.number().int().positive();
const reason = z.string().trim().min(1).max(2000);

export const medicationChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('order'), medicineId: id, dose: z.string().trim().min(1).max(120), route: z.string().trim().min(1).max(80),
    notes: z.string().trim().max(2000).optional(), stockUnits: id.max(10000), dueAt: z.iso.datetime({ offset: true }) }),
  z.object({ action: z.literal('administer'), doseId: id, givenAt: z.iso.datetime({ offset: true }), note: z.string().trim().max(2000).optional() }),
  z.object({ action: z.enum(['omit', 'cancel']), doseId: id, note: reason }),
]);

export async function readMedicationChart(stayId: number, actor: CareActor) {
  const stay = await prisma.careStay.findUnique({ where: { id: stayId, AND: [doctorScope(actor)] }, select: {
    id: true, status: true, admittedAt: true, patient: { select: { id: true, firstName: true, lastName: true } },
    doses: { orderBy: [{ dueAt: 'asc' }, { id: 'asc' }], include: { medicine: { select: { strength: true, stock: true } },
      movement: { select: { batchAllocations: allocationDisplay } } } },
  } });
  if (!stay) throw new OutpatientError('Care episode not found.', 404);
  const medicines = actor.role === 'DOCTOR' && stay.status === 'ADMITTED' ? await prisma.medicine.findMany({
    where: { deletedAt: null, status: { not: 'DISCONTINUED' } }, select: { id: true, medicineName: true, strength: true, dosageForm: true }, orderBy: { medicineName: 'asc' },
  }) : [];
  return { stay, medicines };
}

export async function changeMedication(stayId: number, actor: CareActor, input: z.infer<typeof medicationChange>) {
  const prescribe = input.action === 'order' || input.action === 'cancel';
  if (actor.role !== (prescribe ? 'DOCTOR' : 'NURSE')) throw new OutpatientError('This medication action requires the responsible clinical role.', 403);
  return prisma.$transaction(async tx => {
    const stay = await tx.careStay.findUnique({ where: { id: stayId, AND: [doctorScope(actor)] }, select: { status: true, admittedAt: true, endedAt: true } });
    if (!stay) throw new OutpatientError('Care episode not found.', 404);
    if (stay.status !== 'ADMITTED' || !stay.admittedAt || stay.endedAt) throw new OutpatientError('Medication actions require an active inpatient admission.');
    if (input.action === 'order') {
      const medicine = await tx.medicine.findFirst({ where: { id: input.medicineId, deletedAt: null, status: { not: 'DISCONTINUED' } } });
      if (!medicine) throw new OutpatientError('Choose an active medicine.', 400);
      const dueAt = new Date(input.dueAt);
      if (dueAt < stay.admittedAt) throw new OutpatientError('The scheduled time precedes the admission.', 400);
      return tx.inpatientDose.create({ data: { stayId, medicineId: medicine.id, medicineName: `${medicine.medicineName} · ${medicine.strength}`,
        dose: input.dose, route: input.route, notes: input.notes, stockUnits: input.stockUnits, dueAt, orderedById: actor.id, orderedByName: actor.name } });
    }
    const dose = await tx.inpatientDose.findFirst({ where: { id: input.doseId, stayId }, include: { medicine: true } });
    if (!dose) throw new OutpatientError('Medication dose not found.', 404);
    if (dose.status !== 'ORDERED') throw new OutpatientError('This dose has already been charted or cancelled.');
    let movementId: number | undefined;
    let administeredAt: Date | undefined;
    if (input.action === 'administer') {
      administeredAt = new Date(input.givenAt);
      if (administeredAt > new Date() || administeredAt < stay.admittedAt || administeredAt < dose.orderedAt) throw new OutpatientError('Enter an administration time after the order and within the admission.', 400);
      const { medicine } = dose;
      if (medicine.deletedAt || medicine.status === 'DISCONTINUED') throw new OutpatientError('This medicine is no longer active.');
      const balanceAfter = medicine.stock - dose.stockUnits;
      if (balanceAfter < 0) throw new OutpatientError('Insufficient stock to chart the ordered quantity.');
      const allocations = await reserveBatches(tx, medicine.id, dose.stockUnits);
      await tx.medicine.update({ where: { id: medicine.id }, data: { stock: balanceAfter, status: computeMedicineStatus(balanceAfter, medicine.minimumStock) } });
      const movement = await tx.stockMovement.create({ data: { medicineId: medicine.id, kind: 'INPATIENT_ADMINISTRATION', quantityDelta: -dose.stockUnits,
        balanceAfter, unitPriceMinor: medicine.unitPriceMinor, actorId: actor.id, batchAllocations: { create: allocations } } });
      movementId = movement.id;
    }
    return tx.inpatientDose.update({ where: { id: dose.id }, data: {
      status: input.action === 'administer' ? 'GIVEN' : input.action === 'omit' ? 'OMITTED' : 'CANCELLED',
      chartedAt: new Date(), administeredAt, chartedById: actor.id, chartedByName: actor.name, chartNote: input.note, movementId,
    } });
  });
}
