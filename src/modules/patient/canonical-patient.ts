import type { Prisma } from '@prisma/client';

export const activePatient = { mergeAsSource: { is: null } } satisfies Prisma.PatientWhereInput;

export async function canonicalPatientId(db: Prisma.TransactionClient, id: number): Promise<number | null> {
  const rows = await db.$queryRaw<{ id: number }[]>`
    WITH RECURSIVE lineage(id) AS (
      SELECT "id" FROM "Patient" WHERE "id" = ${id}
      UNION
      SELECT m."targetId" FROM "PatientMerge" m JOIN lineage ON m."sourceId" = lineage.id
      WHERE m."completedAt" IS NOT NULL
    )
    SELECT lineage.id FROM lineage
    WHERE NOT EXISTS (SELECT 1 FROM "PatientMerge" m WHERE m."sourceId" = lineage.id)
  `;
  return rows.length ? Number(rows[0].id) : null;
}
