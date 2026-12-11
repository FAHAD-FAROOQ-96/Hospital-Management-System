import { createAccessControl } from "better-auth/plugins/access";

// ---------------------------------------------------------------------------
// Statements — every resource and its allowed actions
// ---------------------------------------------------------------------------
// The `user` and `session` resources mirror Better Auth's built-in admin
// statements exactly so the plugin's internal checks still work.
// All domain-specific resources are added below them.
// ---------------------------------------------------------------------------
const statements = {
  // ── Better Auth built-ins (must be present for the plugin to work) ──────
  user: [
    "create",
    "list",
    "set-role",
    "ban",
    "impersonate",
    "impersonate-admins",
    "delete",
    "set-password",
    "set-email",
    "get",
    "update",
  ],
  session: ["list", "revoke", "delete"],

  // ── Domain resources ─────────────────────────────────────────────────────
  employee: ["create", "read", "update", "delete", "list"],
  "admin-user": ["create", "read", "update", "delete", "list"],
  doctor: ["create", "read", "update", "delete", "list"],
  patient: ["create", "read", "update", "delete", "list"],
  receptionist: ["create", "read", "update", "delete", "list"],
  appointment: ["create", "read", "update", "delete", "list"],
  prescription: ["create", "read", "update", "delete", "list"],
  laboratory: ["create", "read", "update", "delete", "list"],
  pharmacy: ["create", "read", "update", "delete", "list"],
  billing: ["create", "read", "update", "delete", "list"],
  reports: ["read", "list"],
} as const;

// ---------------------------------------------------------------------------
// Access control instance (shared across auth.ts and server-side helpers)
// ---------------------------------------------------------------------------
export const ac = createAccessControl(statements);

export const pharmacistRole = ac.newRole({ pharmacy: ['read', 'list'] });
export const nurseRole = ac.newRole({ patient: ['read'] });
export const imagingRole = ac.newRole({});

// ---------------------------------------------------------------------------
// SUPER_ADMIN — unrestricted access to all resources and actions
// ---------------------------------------------------------------------------
export const superAdminRole = ac.newRole({
  // Built-in Better Auth admin permissions
  user: [
    "create", "list", "set-role", "ban", "impersonate",
    "impersonate-admins", "delete", "set-password", "set-email", "get", "update",
  ],
  session: ["list", "revoke", "delete"],

  // Domain permissions — full CRUD everywhere
  employee: ["create", "read", "update", "delete", "list"],
  "admin-user": ["create", "read", "update", "delete", "list"],
  doctor: ["create", "read", "update", "delete", "list"],
  patient: ["create", "read", "update", "delete", "list"],
  receptionist: ["create", "read", "update", "delete", "list"],
  appointment: ["create", "read", "update", "delete", "list"],
  prescription: ["create", "read", "update", "delete", "list"],
  laboratory: ["create", "read", "update", "delete", "list"],
  pharmacy: ["create", "read", "update", "delete", "list"],
  billing: ["create", "read", "update", "delete", "list"],
  reports: ["read", "list"],
});

// ---------------------------------------------------------------------------
// ADMIN — manage hospital operations; cannot touch SUPER_ADMIN resources
// ---------------------------------------------------------------------------
export const adminRole = ac.newRole({
  // Built-in Better Auth — restricted: no impersonate-admins, no delete
  user: ["create", "list", "set-role", "ban", "impersonate", "set-password", "set-email", "get", "update"],
  session: ["list", "revoke"],

  // Domain permissions — manage employees, doctors, patients, appointments
  employee: ["create", "read", "update", "delete", "list"],
  doctor: ["create", "read", "update", "delete", "list"],
  patient: ["create", "read", "update", "list"],
  receptionist: ["create", "read", "update", "list"],
  appointment: ["create", "read", "update", "delete", "list"],
  prescription: ["read", "list"],
  laboratory: ["create", "read", "update", "list"],
  pharmacy: ["create", "read", "update", "list"],
  billing: ["create", "read", "update", "list"],
  reports: ["read", "list"],
});

// ---------------------------------------------------------------------------
// DOCTOR — clinical access: patients, prescriptions, appointments
// ---------------------------------------------------------------------------
export const doctorRole = ac.newRole({
  patient: ["read", "list"],
  appointment: ["read", "update", "list"],
  prescription: ["create", "read", "update", "list"],
  laboratory: ["read", "list"],
  pharmacy: ["read", "list"],
});

// ---------------------------------------------------------------------------
// LAB_TECHNICIAN — lab operations: patient info, lab requests, and test status
// ---------------------------------------------------------------------------
export const labTechnicianRole = ac.newRole({
  patient: ["read", "list"],
  appointment: ["read", "list"],
  prescription: ["read", "list"],
  laboratory: ["create", "read", "update", "list"],
  pharmacy: ["read", "list"],
  reports: ["read", "list"],
});

// ---------------------------------------------------------------------------
// RECEPTIONIST — front-desk: patients, appointments, billing
// ---------------------------------------------------------------------------
export const receptionistRole = ac.newRole({
  patient: ["create", "read", "update", "list"],
  appointment: ["create", "read", "update", "list"],
  billing: ["create", "read", "update", "list"],
  doctor: ["read", "list"],
});

// ---------------------------------------------------------------------------
// PATIENT — self-service: own profile, own appointments, own prescriptions
// ---------------------------------------------------------------------------
export const patientRole = ac.newRole({
  patient: ["read", "update"],
  appointment: ["read", "list"],
  prescription: ["read", "list"],
});
