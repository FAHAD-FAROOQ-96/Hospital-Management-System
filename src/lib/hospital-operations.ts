import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { computeMedicineStatus } from '@/modules/inventory/medicine/medicine.service';
import { batchIdentity, receiveBatch } from '@/lib/stock-batches';

export const managers = ['ADMIN', 'SUPER_ADMIN'] as const;
export const staffRoles = [...managers, 'RECEPTIONIST', 'NURSE', 'DOCTOR', 'PHARMACIST', 'LAB_TECHNICIAN', 'RADIOLOGY_TECHNICIAN', 'RADIOLOGIST'] as const;
export const isManager = (role?: string | null) => role === 'ADMIN' || role === 'SUPER_ADMIN';
export const positiveId = z.number().int().positive();
const quantity = positiveId.max(100000);
const text = z.string().trim().min(1);
const supplier = z.object({ name: text.max(120), contactName: z.string().trim().max(120), email: z.union([z.literal(''), z.email()]), phone: z.string().trim().max(40), active: z.boolean() });
export const procurementChange = z.discriminatedUnion('action', [
  supplier.extend({ action: z.literal('supplier'), id: positiveId.optional() }),
  z.object({ action: z.literal('order'), supplierId: positiveId, lines: z.array(z.object({ medicineId: positiveId, quantity, unitCostMinor: z.number().int().min(0).max(100000000) })).min(1).max(50) }),
  z.object({ action: z.literal('receive'), orderId: positiveId, reference: text.max(120), requestKey: z.uuid(), lines: z.array(z.object({ lineId: positiveId, quantity, batch: batchIdentity.optional() })).min(1).max(50) }),
  z.object({ action: z.literal('close'), orderId: positiveId }),
]);

export async function changeProcurement(actorId: string, input: z.infer<typeof procurementChange>) {
  return prisma.$transaction(async tx => {
    if (input.action === 'supplier') {
      const { id, name, email, phone, contactName, active } = input;
      const data = { name, email: email || null, phone: phone || null, contactName: contactName || null, active };
      if (await tx.supplier.findFirst({ where: { name, id: id ? { not: id } : undefined }, select: { id: true } })) throw new OutpatientError('A supplier with this name already exists.');
      if (!id) return tx.supplier.create({ data });
      const result = await tx.supplier.updateMany({ where: { id }, data });
      if (!result.count) throw new OutpatientError('Supplier not found.', 404);
      return { id };
    }
    if (input.action === 'order') {
      const ids = new Set(input.lines.map(line => line.medicineId));
      if (ids.size !== input.lines.length) throw new OutpatientError('List each medicine only once.', 400);
      if (!await tx.supplier.findFirst({ where: { id: input.supplierId, active: true } })) throw new OutpatientError('Choose an active supplier.');
      const count = await tx.medicine.count({ where: { id: { in: [...ids] }, deletedAt: null, status: { not: 'DISCONTINUED' } } });
      if (count !== ids.size) throw new OutpatientError('One or more medicines are unavailable for procurement.');
      return tx.purchaseOrder.create({ data: { supplierId: input.supplierId, actorId, lines: { create: input.lines } } });
    }
    if (input.action === 'receive') {
      const previous = await tx.purchaseReceipt.findUnique({ where: { requestKey: input.requestKey }, include: { lines: { include: {
        movement: { include: { batchAllocations: { include: { batch: true } } } },
      } } } });
      if (previous) {
        if (previous.actorId !== actorId || previous.orderId !== input.orderId || previous.reference !== input.reference || previous.lines.length !== input.lines.length ||
          previous.lines.some(line => {
            const matches = input.lines.filter(item => item.lineId === line.lineId);
            const item = matches[0];
            const batch = line.movement.batchAllocations[0]?.batch;
            return matches.length !== 1 || item.quantity !== line.quantity || item.batch?.lot !== batch?.lot || item.batch?.expiresOn !== batch?.expiresOn;
          })) throw new OutpatientError('This receipt key was already used.');
        return previous;
      }
    }
    const order = await tx.purchaseOrder.findUnique({ where: { id: input.orderId }, include: { lines: { include: { medicine: true, receipts: true } } } });
    if (!order) throw new OutpatientError('Purchase order not found.', 404);
    if (!['ORDERED', 'PARTIAL'].includes(order.status)) throw new OutpatientError('This purchase order is closed.');
    if (input.action === 'close') return tx.purchaseOrder.update({ where: { id: order.id }, data: { status: order.status === 'PARTIAL' ? 'CLOSED_PARTIAL' : 'CANCELLED' } });
    const quantities = new Map(input.lines.map(line => [line.lineId, line.quantity]));
    if (quantities.size !== input.lines.length || [...quantities.keys()].some(id => !order.lines.some(line => line.id === id))) throw new OutpatientError('Select valid purchase lines.', 400);
    const receipt = await tx.purchaseReceipt.create({ data: { orderId: order.id, actorId, reference: input.reference, requestKey: input.requestKey } });
    let outstanding = 0;
    for (const line of order.lines) {
      const received = line.receipts.reduce((sum, item) => sum + item.quantity, 0);
      const incoming = quantities.get(line.id) ?? 0;
      if (incoming > line.quantity - received) throw new OutpatientError('Received quantity exceeds the outstanding order.');
      outstanding += line.quantity - received - incoming;
      if (!incoming) continue;
      if (line.medicine.deletedAt) throw new OutpatientError('A received line refers to an archived medicine.');
      const balanceAfter = line.medicine.stock + incoming;
      if (balanceAfter > 2147483647) throw new OutpatientError('The receipt would put stock out of range.');
      const lot = input.lines.find(item => item.lineId === line.id)?.batch;
      const batch = lot ? await receiveBatch(tx, line.medicineId, lot.lot, lot.expiresOn, incoming) : null;
      await tx.medicine.update({ where: { id: line.medicineId }, data: { stock: balanceAfter, status: line.medicine.status === 'DISCONTINUED' ? 'DISCONTINUED' : computeMedicineStatus(balanceAfter, line.medicine.minimumStock) } });
      const movement = await tx.stockMovement.create({ data: { medicineId: line.medicineId, kind: 'PURCHASE_RECEIPT', quantityDelta: incoming, balanceAfter, actorId,
        ...(batch ? { batchAllocations: { create: { batchId: batch.id, quantityDelta: incoming, bucket: 'ON_HAND' } } } : {}) } });
      await tx.purchaseReceiptLine.create({ data: { lineId: line.id, quantity: incoming, receiptId: receipt.id, movementId: movement.id } });
    }
    await tx.purchaseOrder.update({ where: { id: order.id }, data: { status: outstanding ? 'PARTIAL' : 'RECEIVED' } });
    return receipt;
  });
}

export const rosterChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('shift'), id: positiveId.optional(), userId: text.max(120), department: text.max(100), startsAt: z.iso.datetime({ offset: true }), endsAt: z.iso.datetime({ offset: true }) }),
  z.object({ action: z.literal('cancel'), id: positiveId }),
]);

export function activeStaff(): Prisma.UserWhereInput {
  return { role: { in: [...staffRoles] }, status: 'ACTIVE', OR: [{ banned: null }, { banned: false }] };
}

export async function changeRoster(actorId: string, input: z.infer<typeof rosterChange>) {
  return prisma.$transaction(async tx => {
    if (input.id && !await tx.rosterShift.findFirst({ where: { id: input.id, cancelledAt: null }, select: { id: true } })) throw new OutpatientError('Active shift not found.', 404);
    if (input.action === 'cancel') return tx.rosterShift.update({ where: { id: input.id }, data: { cancelledAt: new Date(), actorId } });
    const startsAt = new Date(input.startsAt), endsAt = new Date(input.endsAt);
    if (endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > 86_400_000) throw new OutpatientError('Enter a shift of up to 24 hours with the end after the start.', 400);
    if (!await tx.user.findFirst({ where: { ...activeStaff(), id: input.userId }, select: { id: true } })) throw new OutpatientError('Choose an active staff member.');
    if (await tx.rosterShift.findFirst({ where: { userId: input.userId, cancelledAt: null, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, ...(input.id ? { id: { not: input.id } } : {}) }, select: { id: true } })) throw new OutpatientError('This staff member already has an overlapping shift.');
    const data = { userId: input.userId, department: input.department, startsAt, endsAt, actorId };
    return input.id ? tx.rosterShift.update({ where: { id: input.id }, data }) : tx.rosterShift.create({ data });
  });
}

export const incidentChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('report'), title: text.max(150), category: z.enum(['PATIENT_SAFETY', 'MEDICATION', 'EQUIPMENT', 'SECURITY', 'OTHER']), severity: z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']), location: text.max(120), details: text.max(10000) }),
  z.object({ action: z.literal('review'), id: positiveId, status: z.enum(['IN_REVIEW', 'RESOLVED', 'OPEN']), note: text.max(5000) }),
]);
