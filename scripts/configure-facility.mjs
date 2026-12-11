import { PrismaClient } from '@prisma/client';

const code = (process.env.HMS_FACILITY_CODE || 'MAIN').trim().toUpperCase();
if (!/^[A-Z][A-Z0-9_-]{1,19}$/.test(code)) throw new Error('Set a valid HMS_FACILITY_CODE before binding the database.');
const prisma = new PrismaClient();
try {
  await prisma.$transaction(async tx => {
    const current = await tx.facilityIdentity.findUnique({ where: { id: 1 } });
    if (current && current.code !== code) throw new Error('This database is already bound to another facility.');
    if (!current) await tx.facilityIdentity.create({ data: { id: 1, code } });
  });
  console.log(`Database bound to facility ${code}.`);
} finally {
  await prisma.$disconnect();
}
