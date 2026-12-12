import prisma from '@/lib/dbConnect';
import type { Prisma } from '@prisma/client';

type Actor = { id: string; role?: string | null };
type RecordKind = 'CLINICAL_CHART' | 'PATIENT_HISTORY' | 'LAB_REPORT' | 'PAYMENT_RECEIPT' | 'REFUND_RECEIPT' | 'PORTAL';

export function recordRead(actor: Actor, recordType: RecordKind, id: number, db: Prisma.TransactionClient = prisma) {
  return db.recordAccessEvent.create({ data: { actorId: actor.id, actorRole: actor.role ?? 'user',
    recordType, recordId: String(id) }, select: { id: true } });
}
