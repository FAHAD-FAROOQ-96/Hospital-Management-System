import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { seedDepartmentSamples } from './seed-demo-departments.mjs';
import { demoConfig, demoEmail, demoId, demoRoles } from './demo-config.mjs';

const { database, password } = demoConfig();
const prisma = new PrismaClient({ datasourceUrl: database });
const now = new Date();
const day = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' }).format(value);

try {
  const seeded = await prisma.user.findUnique({ where: { id: demoId('admin') }, include: { accounts: true } });
  if (seeded) {
    const account = seeded.accounts.find(row => row.providerId === 'credential');
    if (!account?.password || !await bcrypt.compare(password, account.password)) {
      throw new Error('Demo admin password differs from the configured password. Use the existing password or provision a fresh demo database.');
    }
    console.log('Demo fixtures already present.');
  } else {
    const hash = await bcrypt.hash(password, 10);
    await prisma.$transaction(async tx => {
      const existing = await Promise.all([tx.user.count(), tx.patient.count(), tx.appointment.count(), tx.medicine.count(), tx.laboratoryTest.count()]);
      if (existing.some(Boolean)) throw new Error('Demo seeding requires a new database with no accounts or records.');
      for (const [name, role] of Object.entries(demoRoles)) {
        const id = demoId(name);
        await tx.user.create({ data: {
          id, name: 'Demo ' + name, email: demoEmail(name), emailVerified: true, role, createdAt: now, updatedAt: now,
          accounts: { create: { id: id + '-credential', accountId: id, providerId: 'credential', password: hash, createdAt: now, updatedAt: now } },
        } });
      }
      async function physician(account) {
        return tx.doctor.create({ data: { userId: demoId(account), name: 'Demo ' + account, specialization: 'General practice',
          availability: { create: Array.from({ length: 7 }, (_, weekday) => ({ weekday, startMinute: 0, endMinute: 1440 })) },
        } });
      }
      const doctor = await physician('doctor');
      await physician('covering-doctor');

      const template = await tx.laboratoryTest.create({ data: { id: 'hms-demo-template', code: 'DEMO-001', name: 'Demo Lab Panel', basePrice: 350 } });
      await tx.test.create({ data: { testName: template.name, category: 'Demo', price: template.basePrice, laboratoryTestId: template.id } });
      const medicine = await tx.medicine.create({ data: { medicineName: 'Demo Medicine', strength: 'Demo strength',
        dosageForm: 'Tablet', stock: 100, unitPriceMinor: 12500,
      } });
      const batch = await tx.medicineBatch.create({ data: { medicineId: medicine.id, lot: 'DEMO-LOT', expiresOn: '2099-12-31', onHand: 100 } });
      await tx.stockMovement.create({ data: { medicineId: medicine.id, kind: 'OPENING', quantityDelta: 100, balanceAfter: 100,
        batchAllocations: { create: { batchId: batch.id, quantityDelta: 100, bucket: 'ON_HAND' } },
      } });
      const patient = await tx.patient.create({ data: { firstName: 'Demo', lastName: 'Patient', phone: '00000000000',
        gender: 'OTHER', dateOfBirth: new Date('1996-01-01T00:00:00Z'),
        portalLink: { create: { userId: demoId('patient'), enabled: true } },
      } });
      const visitDate = day(new Date(now.getTime() + 2 * 86_400_000));
      await tx.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, firstName: 'Demo', lastName: 'Patient',
        phone: '00000000000', age: 30, gender: 'OTHER', paymentMethod: 'CASH', fee: 500, appointmentType: 'CHECKUP',
        appointmentDate: new Date(visitDate + 'T00:00:00Z'), appointmentTime: '10:00', createdByUserId: demoId('reception'),
      } });
      await tx.careWard.create({ data: { name: 'Demo Ward', kind: 'INPATIENT', beds: { create: { label: 'A' } } } });
      await tx.externalLabPartner.create({ data: { name: 'Demo Reference Laboratory' } });
      await tx.payer.createMany({ data: [{ name: 'Demo Health Plan', kind: 'INSURANCE' }, { name: 'Demo Employer', kind: 'CORPORATE' }] });
    });
    console.log('Created synthetic patients, appointments, catalogs, and role accounts.');
  }
  await seedDepartmentSamples(prisma, now);
} finally {
  await prisma.$disconnect();
}
