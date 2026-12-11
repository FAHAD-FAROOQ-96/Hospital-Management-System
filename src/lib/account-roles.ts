export function includesAdministrativeRole(value: unknown): boolean {
  const roles = Array.isArray(value) ? value : [value];
  return roles.some(role => typeof role === 'string' && role.split(',').some(entry =>
    ['ADMIN', 'SUPER_ADMIN'].includes(entry.trim().toUpperCase()),
  ));
}
