import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { OutpatientError } from '@/lib/outpatient-errors';

export const specimenIdentifier = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,79}$/);

export async function recordSpecimen(tx: Prisma.TransactionClient, requestId: number, actorId: string, identifier?: string) {
  const prior = await tx.labSpecimen.findUnique({ where: { requestId } });
  if (prior) {
    if (identifier && identifier !== prior.identifier) throw new OutpatientError('This order already has a specimen ID.');
    return prior;
  }
  const label = identifier ?? `SP-${randomUUID().toUpperCase()}`;
  if (await tx.labSpecimen.findUnique({ where: { identifier: label } })) throw new OutpatientError('This specimen ID is already assigned to another order.');
  return tx.labSpecimen.create({ data: { requestId, actorId, identifier: label } });
}
