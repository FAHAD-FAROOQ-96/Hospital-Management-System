import type { ReactNode } from 'react';
import { requireRole } from '@/lib/server-auth';
import { managers } from '@/lib/hospital-operations';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole(...managers);
  return children;
}
