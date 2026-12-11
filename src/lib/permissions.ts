/**
 * Named permission constants for every domain resource and action.
 *
 * Use these in server components, route handlers, and server actions
 * together with `assertPermission()` or `hasAdminPermission()` from
 * `server-auth.ts` to enforce fine-grained access control.
 *
 * Example:
 *   await assertPermission(P.pharmacy.update);
 *   await assertPermission(P.reports.read);
 */

type Permission = Record<string, string[]>;

const make =
  (resource: string) =>
  (actions: string[]): Permission => ({ [resource]: actions });

const employee     = make("employee");
const adminUser    = make("admin-user");
const doctor       = make("doctor");
const patient      = make("patient");
const receptionist = make("receptionist");
const appointment  = make("appointment");
const prescription = make("prescription");
const laboratory   = make("laboratory");
const pharmacy     = make("pharmacy");
const billing      = make("billing");
const reports      = make("reports");

// Built-in Better Auth user/session permissions
const user    = make("user");
const session = make("session");

export const P = {
  // ── Employee ──────────────────────────────────────────────────────────────
  employee: {
    create: employee(["create"]),
    read:   employee(["read"]),
    update: employee(["update"]),
    delete: employee(["delete"]),
    list:   employee(["list"]),
    manage: employee(["create", "read", "update", "delete", "list"]),
  },

  // ── Admin User ────────────────────────────────────────────────────────────
  adminUser: {
    create: adminUser(["create"]),
    read:   adminUser(["read"]),
    update: adminUser(["update"]),
    delete: adminUser(["delete"]),
    list:   adminUser(["list"]),
    manage: adminUser(["create", "read", "update", "delete", "list"]),
  },

  // ── Doctor ────────────────────────────────────────────────────────────────
  doctor: {
    create: doctor(["create"]),
    read:   doctor(["read"]),
    update: doctor(["update"]),
    delete: doctor(["delete"]),
    list:   doctor(["list"]),
    manage: doctor(["create", "read", "update", "delete", "list"]),
  },

  // ── Patient ───────────────────────────────────────────────────────────────
  patient: {
    create: patient(["create"]),
    read:   patient(["read"]),
    update: patient(["update"]),
    delete: patient(["delete"]),
    list:   patient(["list"]),
    manage: patient(["create", "read", "update", "delete", "list"]),
  },

  // ── Receptionist ──────────────────────────────────────────────────────────
  receptionist: {
    create: receptionist(["create"]),
    read:   receptionist(["read"]),
    update: receptionist(["update"]),
    delete: receptionist(["delete"]),
    list:   receptionist(["list"]),
    manage: receptionist(["create", "read", "update", "delete", "list"]),
  },

  // ── Appointment ───────────────────────────────────────────────────────────
  appointment: {
    create: appointment(["create"]),
    read:   appointment(["read"]),
    update: appointment(["update"]),
    delete: appointment(["delete"]),
    list:   appointment(["list"]),
    manage: appointment(["create", "read", "update", "delete", "list"]),
  },

  // ── Prescription ──────────────────────────────────────────────────────────
  prescription: {
    create: prescription(["create"]),
    read:   prescription(["read"]),
    update: prescription(["update"]),
    delete: prescription(["delete"]),
    list:   prescription(["list"]),
    manage: prescription(["create", "read", "update", "delete", "list"]),
  },

  // ── Laboratory ────────────────────────────────────────────────────────────
  laboratory: {
    create: laboratory(["create"]),
    read:   laboratory(["read"]),
    update: laboratory(["update"]),
    delete: laboratory(["delete"]),
    list:   laboratory(["list"]),
    manage: laboratory(["create", "read", "update", "delete", "list"]),
  },

  // ── Pharmacy ──────────────────────────────────────────────────────────────
  pharmacy: {
    create: pharmacy(["create"]),
    read:   pharmacy(["read"]),
    update: pharmacy(["update"]),
    delete: pharmacy(["delete"]),
    list:   pharmacy(["list"]),
    manage: pharmacy(["create", "read", "update", "delete", "list"]),
  },

  // ── Billing ───────────────────────────────────────────────────────────────
  billing: {
    create: billing(["create"]),
    read:   billing(["read"]),
    update: billing(["update"]),
    delete: billing(["delete"]),
    list:   billing(["list"]),
    manage: billing(["create", "read", "update", "delete", "list"]),
  },

  // ── Reports ───────────────────────────────────────────────────────────────
  reports: {
    read: reports(["read"]),
    list: reports(["list"]),
  },

  // ── Better Auth built-ins ─────────────────────────────────────────────────
  user: {
    create:          user(["create"]),
    list:            user(["list"]),
    setRole:         user(["set-role"]),
    ban:             user(["ban"]),
    impersonate:     user(["impersonate"]),
    impersonateAdmin:user(["impersonate-admins"]),
    delete:          user(["delete"]),
    setPassword:     user(["set-password"]),
    setEmail:        user(["set-email"]),
    get:             user(["get"]),
    update:          user(["update"]),
  },

  session: {
    list:   session(["list"]),
    revoke: session(["revoke"]),
    delete: session(["delete"]),
  },
} as const;
