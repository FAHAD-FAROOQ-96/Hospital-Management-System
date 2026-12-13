import { ZodError } from 'zod';
import { errorMessage } from '@/lib/error-message';
import { NextResponse } from "next/server";
import {
  getMedicineById,
  updateMedicine,
  deleteMedicine,
} from "../../../../../../modules/inventory/medicine/medicine.service";
import { updateMedicineSchema } from "../../../../../../modules/inventory/medicine/medicine.schema";
import { assertPermissionApi, getSession } from "@/lib/server-auth";
import { P } from "@/lib/permissions";

interface Params { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const denied = await assertPermissionApi(P.pharmacy.read);
  if (denied) return denied;

  try {
    const { id } = await params;
    const medicine = await getMedicineById(parseInt(id, 10));
    if (!medicine) {
      return NextResponse.json({ error: "Medicine not found" }, { status: 404 });
    }
    return NextResponse.json({ data: medicine }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/admin/inventory/medicines/[id]] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to fetch medicine") }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  const denied = await assertPermissionApi(P.pharmacy.update);
  if (denied) return denied;

  try {
    const { id } = await params;
    const body = await request.json();
    const validated = updateMedicineSchema.parse(body);
    const medicine = await updateMedicine(parseInt(id, 10), validated, (await getSession())?.user.id);
    return NextResponse.json({ data: medicine, message: "Medicine updated successfully" }, { status: 200 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Validation Error", details: error.issues }, { status: 400 });
    }
    console.error("[PUT /api/admin/inventory/medicines/[id]] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to update medicine") }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const denied = await assertPermissionApi(P.pharmacy.delete);
  if (denied) return denied;

  try {
    const { id } = await params;
    await deleteMedicine(parseInt(id, 10));
    return NextResponse.json({ message: "Medicine deleted successfully" }, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/admin/inventory/medicines/[id]] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to delete medicine") }, { status: 500 });
  }
}
