import { errorMessage } from '@/lib/error-message';
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

/**
 * POST /api/admin/users
 *
 * Creates a new user via the Better Auth Admin Plugin's `createUser`
 * endpoint. Only SUPER_ADMIN or ADMIN may call this route.
 *
 * Body: { email, password, name, role }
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

    const { email, password, name, role } = await request.json();

    if (!email || !name) {
      return NextResponse.json(
        { error: "email and name are required" },
        { status: 400 }
      );
    }

    // Prevent ADMIN from assigning privileged roles
    if (session.user.role === "ADMIN") {
      const restrictedRoles = ["SUPER_ADMIN", "ADMIN"];
      if (restrictedRoles.includes(role)) {
        return NextResponse.json(
          { error: "ADMIN cannot assign SUPER_ADMIN or ADMIN roles" },
          { status: 403 }
        );
      }
    }

    // Use the Admin Plugin's server-side createUser API
    const result = await auth.api.createUser({
      body: {
        email,
        password,
        name,
        role: role ?? "user",
      },
      headers: await headers(),
    });

    return NextResponse.json({ success: true, user: result.user });
  } catch (error) {
    return NextResponse.json(
      { error: errorMessage(error, "Failed to create user") },
      { status: 500 }
    );
  }
}
