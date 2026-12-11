import { NextRequest, NextResponse } from "next/server";
import { authorizeRoleApi } from '@/lib/server-auth';
import { appointmentReaderRoles, appointmentReadScope } from '@/lib/record-access';
import { searchAppointmentsByPhone } from "@/modules/appointment/appointment.service";

export async function GET(req: NextRequest) {
  const { denied, user } = await authorizeRoleApi(...appointmentReaderRoles);
  if (denied) return denied;
  try {
    const searchParams = req.nextUrl.searchParams;
    const phone = searchParams.get("phone")?.trim();

    if (!phone) {
      return NextResponse.json(
        { error: "Phone number is required for search." },
        { status: 400 }
      );
    }

    const appointments = await searchAppointmentsByPhone(phone, appointmentReadScope(user));
    return NextResponse.json(appointments, { status: 200 });
  } catch (error) {
    console.error("Search API Error:", error);
    return NextResponse.json(
      { error: "Failed to search appointments. Please try again." },
      { status: 500 }
    );
  }
}
