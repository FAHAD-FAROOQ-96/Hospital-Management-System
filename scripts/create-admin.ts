import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const prisma = new PrismaClient();

async function main() {
  const config = z.object({
    HMS_ADMIN_EMAIL: z.email(),
    HMS_ADMIN_PASSWORD: z.string().min(12).refine(value => Buffer.byteLength(value, 'utf8') <= 72),
    HMS_ADMIN_NAME: z.string().trim().min(1).default('Hospital Administrator'),
  }).safeParse(process.env);
  if (!config.success) {
    throw new Error('Set a valid HMS_ADMIN_EMAIL and an HMS_ADMIN_PASSWORD of at least 12 characters and at most 72 UTF-8 bytes.');
  }

  const email = config.data.HMS_ADMIN_EMAIL.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { role: true } });
  if (existing?.role === 'SUPER_ADMIN') {
    console.log('A super-admin account already exists for that email.');
    return;
  }
  if (existing) throw new Error('This email already belongs to another account.');

  const id = randomUUID();
  const now = new Date();
  await prisma.user.create({ data: {
    id, email, name: config.data.HMS_ADMIN_NAME, emailVerified: true, role: 'SUPER_ADMIN', createdAt: now, updatedAt: now,
    accounts: { create: { id: randomUUID(), accountId: id, providerId: 'credential', password: await bcrypt.hash(config.data.HMS_ADMIN_PASSWORD, 10), createdAt: now, updatedAt: now } },
  } });
  console.log('Super-admin account created.');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Unable to create the administrator.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
