import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { requireAdminOrSuperAdmin } from '@/lib/server-auth';

async function linkCatalog(form: FormData) {
  'use server';
  await requireAdminOrSuperAdmin();
  const data = z.object({ catalog: z.coerce.number().int().positive(), template: z.string().trim().min(1).max(150) })
    .safeParse(Object.fromEntries(form));
  if (!data.success) redirect('/operations/lab-catalog?result=missing');
  const linked = await prisma.$transaction(async tx => {
    const item = await tx.test.findFirst({ where: { id: data.data.catalog, deletedAt: null, laboratoryTestId: null }, select: { id: true } });
    const template = await tx.laboratoryTest.findFirst({ where: { id: data.data.template, catalogItem: { is: null } }, select: {
      id: true, status: true, basePrice: true,
    } });
    if (!item || !template) return false;
    await tx.test.update({ where: { id: item.id }, data: { laboratoryTestId: template.id,
      price: template.basePrice === null ? undefined : template.basePrice, status: template.status === 'ACTIVE' ? 'AVAILABLE' : 'NOT_AVAILABLE' } });
    return true;
  });
  redirect('/operations/lab-catalog?result=' + (linked ? 'linked' : 'missing'));
}

export default async function LabCatalogPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  await requireAdminOrSuperAdmin();
  const [items, templates] = await Promise.all([
    prisma.test.findMany({ where: { laboratoryTestId: null, deletedAt: null }, orderBy: [{ testName: 'asc' }, { id: 'asc' }] }),
    prisma.laboratoryTest.findMany({ where: { catalogItem: { is: null } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
  ]);
  const result = (await searchParams).result;
  return <main className="mx-auto max-w-3xl space-y-4 p-6">
    <Link href="/operations/reports" className="text-blue-700 underline">Operations reports</Link>
    <h1 className="text-2xl font-semibold">Laboratory catalog linking</h1>
    {result === 'linked' && <p role="status">The catalog item and template are linked.</p>}
    {result === 'missing' && <p role="alert">Choose an active catalog item and an unlinked template.</p>}
    {items.length && templates.length ? <form action={linkCatalog} className="space-y-3 rounded border p-4">
      <p className="text-sm">Verify the test and specimen before linking. The catalog item keeps its number and previous orders keep their records.</p>
      <label className="block">Legacy catalog item
        <select name="catalog" className="block w-full rounded border p-2" defaultValue="" required>
          <option value="" disabled>Select a catalog item</option>
          {items.map(item => <option key={item.id} value={item.id}>{item.testName} · #{item.id} · {item.category}</option>)}
        </select>
      </label>
      <label className="block">Laboratory template
        <select name="template" className="block w-full rounded border p-2" defaultValue="" required>
          <option value="" disabled>Select a template</option>
          {templates.map(template => <option key={template.id} value={template.id}>{template.name} · {template.code} · {template.sampleType || 'specimen unspecified'}</option>)}
        </select>
      </label>
      <button className="rounded bg-blue-700 px-4 py-2 text-white">Link catalog and template</button>
    </form> : <p>Linking becomes available when there is both an unlinked catalog item and an unlinked template.</p>}
  </main>;
}
