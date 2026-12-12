const workspaces: Record<string, string> = {
  SUPER_ADMIN: '/super-admin/dashboard', ADMIN: '/admin/dashboard', DOCTOR: '/doctor/dashboard',
  RECEPTIONIST: '/reception/dashboard', LAB_TECHNICIAN: '/laboratory/tests', NURSE: '/care',
  RADIOLOGIST: '/radiology', RADIOLOGY_TECHNICIAN: '/radiology', PHARMACIST: '/pharmacy',
  PATIENT: '/portal', user: '/portal',
};
export function workspacePath(role?: string | null) {
  return role && Object.hasOwn(workspaces, role) ? workspaces[role] : '/';
}
