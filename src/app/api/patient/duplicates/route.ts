import { NextResponse } from 'next/server';
import { z } from 'zod';
import { managers } from '@/lib/hospital-operations';
import { outpatientErrorResponse } from '@/lib/outpatient-errors';
import { changeDuplicate, duplicateAction, readDuplicateReview, registryId } from '@/lib/patient-merge';
import { authorizeRoleApi } from '@/lib/server-auth';

const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };
const querySchema = z.object({ source: z.coerce.number().pipe(registryId).optional(), target: z.coerce.number().pipe(registryId).optional() })
  .refine(query => query.target === undefined || query.source !== undefined);

export async function GET(request: Request) {
  const { denied, user } = await authorizeRoleApi(...managers);
  if (denied) return denied;
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return NextResponse.json({ error: 'Enter valid patient numbers.' }, { status: 400 });
  try {
    return NextResponse.json(await readDuplicateReview(user, query.data.source, query.data.target), privateResponse);
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi(...managers);
  if (denied) return denied;
  const parsed = duplicateAction.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Choose two patients and complete the review details.' }, { status: 400 });
  try {
    return NextResponse.json(await changeDuplicate(user, parsed.data), privateResponse);
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}
