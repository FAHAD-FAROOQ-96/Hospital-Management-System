import type { ReactNode } from 'react';
import { requireRole } from '@/lib/server-auth';
import { bookingRoles } from '@/lib/record-access';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole(...bookingRoles);
  return children;
}
