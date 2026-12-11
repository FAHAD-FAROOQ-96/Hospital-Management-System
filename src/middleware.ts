import { betterFetch } from "@better-fetch/fetch";
import { NextResponse, type NextRequest } from "next/server";

// ---------------------------------------------------------------------------
// Route → allowed role mapping
// ---------------------------------------------------------------------------
// "null" means any authenticated user may access the route (auth-only guard).
// "MULTI" is handled in code below for routes allowing more than one role.
// ---------------------------------------------------------------------------
const ROLE_ROUTES: Array<{ prefix: string; roles: string[] | null }> = [
  { prefix: "/super-admin", roles: ["SUPER_ADMIN"] },
  { prefix: "/admin",       roles: ["ADMIN"] },
  { prefix: "/doctor",      roles: ["DOCTOR"] },
  { prefix: "/laboratory",  roles: ["ADMIN", "SUPER_ADMIN", "LAB_TECHNICIAN"] },
  { prefix: "/reception",   roles: ["RECEPTIONIST"] },
  { prefix: "/patient",     roles: ["PATIENT"] },
  // Below routes are accessible by multiple roles — any authenticated user passes
  // the middleware; individual pages/APIs do their own fine-grained checks.
  { prefix: "/appointments",   roles: null },
  { prefix: "/prescriptions",  roles: null },
  { prefix: "/medicines",      roles: null },
  { prefix: "/tests",          roles: null },
];

// ---------------------------------------------------------------------------
// Fine-grained role-specific DENY rules (checked before generic routing)
// Format: { path, deniedRoles } — any matching role gets a 403/redirect
// ---------------------------------------------------------------------------
const DENY_RULES: Array<{ path: string; deniedRoles: string[] }> = [
  // Doctors are clinical staff — they don't book appointments, receptionists do
  { path: "/appointments/new", deniedRoles: ["DOCTOR"] },
  // Receptionists handle front-desk only — prescriptions are doctor-only
  { path: "/prescriptions/new", deniedRoles: ["RECEPTIONIST"] },
];

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ── Check if this path requires ANY protection at all ────────────────────
  const routeConfig = ROLE_ROUTES.find((r) => pathname.startsWith(r.prefix));
  const denyRule = DENY_RULES.find((r) => pathname.startsWith(r.path));
  if (!routeConfig && !denyRule) return NextResponse.next();

  // ── Fetch session ─────────────────────────────────────────────────────────
  const { data: sessionData } = await betterFetch<any>("/api/auth/get-session", {
    baseURL: request.nextUrl.origin,
    headers: { cookie: request.headers.get("cookie") || "" },
  });

  if (!sessionData?.session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const userRole = (sessionData.user?.role as string | undefined) ?? "";

  // ── Fine-grained deny rules (role-specific path blocks) ─────────────────
  if (denyRule && denyRule.deniedRoles.includes(userRole)) {
    return NextResponse.redirect(new URL("/unauthorized", request.url));
  }

  // ── Auth-only routes (any authenticated user) ─────────────────────────────
  if (!routeConfig || routeConfig.roles === null) {
    return NextResponse.next();
  }

  // ── Special case: SUPER_ADMIN visiting /admin → redirect to their dashboard
  if (pathname.startsWith("/admin") && userRole === "SUPER_ADMIN") {
    return NextResponse.redirect(new URL("/super-admin/dashboard", request.url));
  }

  // ── Role check ────────────────────────────────────────────────────────────
  if (!routeConfig.roles.includes(userRole)) {
    return NextResponse.redirect(new URL("/unauthorized", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
