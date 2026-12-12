import type { ReactNode } from 'react';
import { requireReceptionist } from '@/lib/server-auth';

export default async function Layout({ children }: { children: ReactNode }) {
  await requireReceptionist();
  return children;
}
