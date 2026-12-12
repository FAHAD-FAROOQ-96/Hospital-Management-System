import type { ReactNode } from 'react';
import { requireDoctor } from '@/lib/server-auth';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireDoctor();
  return children;
}
