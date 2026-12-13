import { ZodError } from 'zod';
import { errorMessage } from '@/lib/error-message';
import { NextResponse } from "next/server";
import { getAllMedicines, createMedicine } from "../../../../../modules/inventory/medicine/medicine.service";
import { createMedicineSchema } from "../../../../../modules/inventory/medicine/medicine.schema";
import { assertPermissionApi, getSession } from "@/lib/server-auth";
import { P } from "@/lib/permissions";

export async function GET(request: Request) {
  const denied = await assertPermissionApi(P.pharmacy.list);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const page      = parseInt(searchParams.get("page")      ?? "1",   10);
    const limit     = parseInt(searchParams.get("limit")     ?? "10",  10);
    const search    = searchParams.get("search")    ?? "";
    const status    = searchParams.get("status")    ?? "";
    const sortBy    = searchParams.get("sortBy")    ?? "updatedAt";
    const sortOrder = (searchParams.get("sortOrder") ?? "desc") as "asc" | "desc";

    const result = await getAllMedicines({ page, limit, search, status, sortBy, sortOrder });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[GET /api/admin/inventory/medicines] Error:", error);
    return NextResponse.json({ error: "Failed to fetch medicines" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await assertPermissionApi(P.pharmacy.create);
  if (denied) return denied;

  try {
    const body = await request.json();
    const validated = createMedicineSchema.parse(body);
    const medicine = await createMedicine(validated, (await getSession())?.user.id);
    return NextResponse.json(
      { data: medicine, message: "Medicine created successfully" },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Validation Error", details: error.issues }, { status: 400 });
    }
    console.error("[POST /api/admin/inventory/medicines] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to create medicine") }, { status: 500 });
  }
}
