import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from '@/lib/dbConnect';

// ---------------------------------------------------------------------------
// Session helper
// ---------------------------------------------------------------------------

/**
 * Returns the current Better Auth session from server-side headers.
 * Returns `null` if the user is not authenticated.
 */
export async function getSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session?.user) return null;
  const account = await prisma.user.findUnique({ where: { id: session.user.id },
    select: { role: true, status: true, banned: true, banExpires: true } });
  if (!account || account.status !== 'ACTIVE' || (account.banned && (!account.banExpires || account.banExpires > new Date()))) return null;
  return { ...session, user: { ...session.user, role: account.role ?? undefined } };
}

// ---------------------------------------------------------------------------
// Role-based redirect guards (Server Components / Server Actions)
// ---------------------------------------------------------------------------

/**
 * Asserts SUPER_ADMIN. Redirects to /login or /unauthorized on failure.
 */
export async function requireSuperAdmin() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "SUPER_ADMIN") redirect("/unauthorized");
  return session;
}

/**
 * Asserts ADMIN. Redirects to /login or /unauthorized on failure.
 * SUPER_ADMIN is intentionally excluded — they use /super-admin/* routes.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/unauthorized");
  return session;
}

/**
 * Asserts ADMIN or SUPER_ADMIN. Redirects on failure.
 */
export async function requireAdminOrSuperAdmin() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const role = session.user.role;
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") redirect("/unauthorized");
  return session;
}

/**
 * Asserts DOCTOR role. Redirects on failure.
 */
export async function requireDoctor() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "DOCTOR") redirect("/unauthorized");
  return session;
}

/**
 * Asserts RECEPTIONIST role. Redirects on failure.
 */
export async function requireReceptionist() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "RECEPTIONIST") redirect("/unauthorized");
  return session;
}

/**
 * Asserts PATIENT role. Redirects on failure.
 */
export async function requirePatient() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "PATIENT") redirect("/unauthorized");
  return session;
}

/**
 * Asserts that the user has one of the supplied roles.
 * Redirects to /login or /unauthorized on failure.
 *
 * @param allowedRoles - One or more role strings.
 */
export async function requireRole(...allowedRoles: string[]) {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (!allowedRoles.includes(session.user.role ?? "")) redirect("/unauthorized");
  return session;
}

// ---------------------------------------------------------------------------
// Permission-based guards (Route Handlers — return NextResponse on failure)
// ---------------------------------------------------------------------------

/**
 * Server-side permission check using the Better Auth Admin Plugin's
 * built-in `userHasPermission` endpoint.
 *
 * Returns `true` when the authenticated user's role grants the requested
 * permission; `false` otherwise (including unauthenticated requests).
 *
 * @param permission - e.g. `{ pharmacy: ["update"] }` or `P.pharmacy.update`
 */
export async function hasAdminPermission(
  permission: Record<string, string[]>
): Promise<boolean> {
  try {
    const result = await auth.api.userHasPermission({
      headers: await headers(),
      body: { permissions: permission },
    });
    return result.success === true;
  } catch {
    return false;
  }
}

/**
 * Asserts a permission inside a **Server Component or Server Action**.
 * Redirects to /unauthorized when the check fails.
 *
 * @param permission - e.g. `P.appointment.create`
 */
export async function assertPermission(
  permission: Record<string, string[]>
): Promise<void> {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const allowed = await hasAdminPermission(permission);
  if (!allowed) redirect("/unauthorized");
}

/**
 * Asserts a permission inside a **Route Handler**.
 * Returns a 401/403 `NextResponse` on failure, or `null` on success.
 *
 * Usage:
 *   const denied = await assertPermissionApi(P.pharmacy.update);
 *   if (denied) return denied;
 *
 * @param permission - e.g. `P.pharmacy.update`
 */
export async function assertPermissionApi(
  permission: Record<string, string[]>
): Promise<NextResponse | null> {
  const session = await getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  const allowed = await hasAdminPermission(permission);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return null;
}

/**
 * Role-based API guard for Route Handlers.
 * Returns a 401/403 `NextResponse` on failure, or `null` on success.
 *
 * Usage:
 *   const denied = await requireRoleApi("ADMIN", "SUPER_ADMIN");
 *   if (denied) return denied;
 *
 * @param allowedRoles - One or more role strings.
 */
export async function requireRoleApi(
  ...allowedRoles: string[]
): Promise<NextResponse | null> {
  return (await authorizeRoleApi(...allowedRoles)).denied;
}

export async function authorizeRoleApi(...allowedRoles: string[]) {
  const session = await getSession();

  if (!session?.user) {
    return { denied: NextResponse.json({ error: "Unauthenticated" }, { status: 401 }), user: null };
  }

  if (!allowedRoles.includes(session.user.role ?? "")) {
    return { denied: NextResponse.json({ error: "Forbidden" }, { status: 403 }), user: null };
  }

  return { denied: null, user: session.user };
}
