import type { ReactNode } from 'react';
import { requireRole } from '@/lib/server-auth';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole('DOCTOR');
  return children;
}
