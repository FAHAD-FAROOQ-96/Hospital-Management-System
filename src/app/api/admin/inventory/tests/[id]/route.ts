import { ZodError } from 'zod';
import { errorMessage } from '@/lib/error-message';
import { NextResponse } from 'next/server';
import {
  getTestById,
  updateTest,
  deleteTest,
} from '../../../../../../modules/inventory/test/test.service';
import { updateTestSchema } from '../../../../../../modules/inventory/test/test.schema';
import { assertPermissionApi, requireRoleApi } from '@/lib/server-auth';
import { P } from '@/lib/permissions';

interface Params { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const denied = await assertPermissionApi(P.laboratory.read);
  if (denied) return denied;
  try {
    const { id } = await params;
    const test = await getTestById(parseInt(id, 10));
    if (!test) {
      return NextResponse.json({ error: 'Test not found' }, { status: 404 });
    }
    return NextResponse.json({ data: test }, { status: 200 });
  } catch (error) {
    console.error('[GET /api/admin/inventory/tests/[id]] Error:', error);
    return NextResponse.json({ error: errorMessage(error, 'Failed to fetch test') }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  const denied = await requireRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json();
    const validated = updateTestSchema.parse(body);
    const test = await updateTest(parseInt(id, 10), validated);
    return NextResponse.json({ data: test, message: 'Test updated successfully' }, { status: 200 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: 'Validation Error', details: error.issues }, { status: 400 });
    }
    console.error('[PUT /api/admin/inventory/tests/[id]] Error:', error);
    return NextResponse.json({ error: errorMessage(error, 'Failed to update test') }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const denied = await requireRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;
  try {
    const { id } = await params;
    await deleteTest(parseInt(id, 10));
    return NextResponse.json({ message: 'Test deleted successfully' }, { status: 200 });
  } catch (error) {
    console.error('[DELETE /api/admin/inventory/tests/[id]] Error:', error);
    return NextResponse.json({ error: errorMessage(error, 'Failed to delete test') }, { status: 500 });
  }
}
