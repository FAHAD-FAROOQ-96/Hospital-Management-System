import { ZodError } from 'zod';
import { errorMessage } from '@/lib/error-message';
import { NextResponse } from "next/server";
import { MedicineStatus } from "@prisma/client";
import { setMedicineStatus } from "../../../../../../../modules/inventory/medicine/medicine.service";
import { setMedicineStatusSchema } from "../../../../../../../modules/inventory/medicine/medicine.schema";
import { assertPermissionApi } from "@/lib/server-auth";
import { P } from "@/lib/permissions";

interface Params { params: Promise<{ id: string }> }

export async function PATCH(request: Request, { params }: Params) {
  const denied = await assertPermissionApi(P.pharmacy.update);
  if (denied) return denied;

  try {
    const { id } = await params;
    const body = await request.json();
    const validated = setMedicineStatusSchema.parse(body);
    const medicine = await setMedicineStatus(parseInt(id, 10), validated.status as MedicineStatus);
    return NextResponse.json(
      { data: medicine, message: `Medicine status set to ${validated.status}.` },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Validation Error", details: error.issues }, { status: 400 });
    }
    console.error("[PATCH /api/admin/inventory/medicines/[id]/status] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to set medicine status") }, { status: 500 });
  }
}
