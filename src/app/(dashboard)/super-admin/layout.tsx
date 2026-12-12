import type { ReactNode } from 'react';
import { requireSuperAdmin } from '@/lib/server-auth';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireSuperAdmin();
  return children;
}
