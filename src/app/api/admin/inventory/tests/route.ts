import { ZodError } from 'zod';
import { errorMessage } from '@/lib/error-message';
import { NextResponse } from "next/server";
import { getAllTests, createTest } from "../../../../../modules/inventory/test/test.service";
import { createTestSchema } from "../../../../../modules/inventory/test/test.schema";
import { assertPermissionApi, requireRoleApi } from "@/lib/server-auth";
import { P } from "@/lib/permissions";

export async function GET(request: Request) {
  const denied = await assertPermissionApi(P.laboratory.list);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const page      = parseInt(searchParams.get("page")      ?? "1",  10);
    const limit     = parseInt(searchParams.get("limit")     ?? "10", 10);
    const search    = searchParams.get("search")    ?? "";
    const status    = searchParams.get("status")    ?? "";
    const category  = searchParams.get("category")  ?? "";
    const sortBy    = searchParams.get("sortBy")    ?? "updatedAt";
    const sortOrder = (searchParams.get("sortOrder") ?? "desc") as "asc" | "desc";

    const result = await getAllTests({ page, limit, search, status, category, sortBy, sortOrder });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[GET /api/admin/inventory/tests] Error:", error);
    return NextResponse.json({ error: "Failed to fetch tests" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await requireRoleApi('ADMIN', 'SUPER_ADMIN');
  if (denied) return denied;

  try {
    const body = await request.json();
    const validated = createTestSchema.parse(body);
    const test = await createTest(validated);
    return NextResponse.json({ data: test, message: "Test created successfully" }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Validation Error", details: error.issues }, { status: 400 });
    }
    console.error("[POST /api/admin/inventory/tests] Error:", error);
    return NextResponse.json({ error: errorMessage(error, "Failed to create test") }, { status: 500 });
  }
}
