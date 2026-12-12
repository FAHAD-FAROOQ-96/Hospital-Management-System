import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/server-auth';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return children;
}
