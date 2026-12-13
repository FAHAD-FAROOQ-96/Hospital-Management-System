import { errorMessage } from '@/lib/error-message';
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

/**
 * POST /api/admin/users/password
 *
 * Resets a user's password via the Better Auth Admin Plugin's
 * `setUserPassword` endpoint. Only SUPER_ADMIN or ADMIN may call this route.
 *
 * Body: { userId, newPassword }
 */
export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (
      !session ||
      (session.user.role !== "SUPER_ADMIN" && session.user.role !== "ADMIN")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { userId, newPassword } = await request.json();

    if (!userId || !newPassword) {
      return NextResponse.json(
        { error: "userId and newPassword are required" },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long" },
        { status: 400 }
      );
    }

    // Use the Admin Plugin's setUserPassword endpoint
    const result = await auth.api.setUserPassword({
      body: {
        userId,
        newPassword,
      },
      headers: await headers(),
    });

    return NextResponse.json({ success: result.status === true });
  } catch (error) {
    return NextResponse.json(
      { error: errorMessage(error, "Failed to set password") },
      { status: 500 }
    );
  }
}
