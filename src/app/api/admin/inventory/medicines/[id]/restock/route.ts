import { ZodError } from 'zod';
import { errorMessage } from '@/lib/error-message';
import { NextResponse } from "next/server";
import { restockMedicine } from "../../../../../../../modules/inventory/medicine/medicine.service";
import { restockMedicineSchema } from "../../../../../../../modules/inventory/medicine/medicine.schema";
import { assertPermissionApi, getSession } from "@/lib/server-auth";
import { P } from "@/lib/permissions";

interface Params { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Params) {
  const denied = await assertPermissionApi(P.pharmacy.update);
  if (denied) return denied;

  try {
    const { id } = await params;
    const body = await request.json();
    const validated = restockMedicineSchema.parse(body);
    const medicine = await restockMedicine(parseInt(id, 10), validated.quantity, (await getSession())?.user.id);
    return NextResponse.json(
      {
        data: medicine,
        message: `Medicine restocked by ${validated.quantity} units. New stock: ${medicine.stock}.`,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Validation Error", details: error.issues }, { status: 400 });
    }
    console.error("[POST /api/admin/inventory/medicines/[id]/restock] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to restock medicine") }, { status: 500 });
  }
}
