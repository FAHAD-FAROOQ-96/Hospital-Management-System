import type { ReactNode } from 'react';
import { requireRole } from '@/lib/server-auth';
import { prescriptionReaderRoles } from '@/lib/record-access';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole(...prescriptionReaderRoles);
  return children;
}
