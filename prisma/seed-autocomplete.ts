import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Medicines and Lab Tests for Pakistan...');

  const medicines = [
    {
      medicineName: 'Panadol',
      genericName: 'Paracetamol',
      strength: '500mg',
      dosageForm: 'Tablet',
      manufacturer: 'GSK Pakistan',
      stock: 1000,
      minimumStock: 100,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Augmentin',
      genericName: 'Amoxicillin / Clavulanate Potassium',
      strength: '625mg',
      dosageForm: 'Tablet',
      manufacturer: 'GSK Pakistan',
      stock: 500,
      minimumStock: 50,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Brufen',
      genericName: 'Ibuprofen',
      strength: '400mg',
      dosageForm: 'Tablet',
      manufacturer: 'Abbott Pakistan',
      stock: 800,
      minimumStock: 50,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Flagyl',
      genericName: 'Metronidazole',
      strength: '400mg',
      dosageForm: 'Tablet',
      manufacturer: 'Sanofi-Aventis Pakistan',
      stock: 600,
      minimumStock: 50,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Arinac',
      genericName: 'Ibuprofen / Pseudoephedrine',
      strength: '200mg/30mg',
      dosageForm: 'Tablet',
      manufacturer: 'Abbott Pakistan',
      stock: 400,
      minimumStock: 40,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Ponstan',
      genericName: 'Mefenamic Acid',
      strength: '250mg',
      dosageForm: 'Tablet',
      manufacturer: 'Pfizer Pakistan',
      stock: 750,
      minimumStock: 60,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Amoxil',
      genericName: 'Amoxicillin',
      strength: '250mg/5ml',
      dosageForm: 'Syrup',
      manufacturer: 'GSK Pakistan',
      stock: 300,
      minimumStock: 30,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Calamox',
      genericName: 'Amoxicillin / Clavulanate Potassium',
      strength: '1g',
      dosageForm: 'Tablet',
      manufacturer: 'Bosch Pharmaceuticals',
      stock: 200,
      minimumStock: 20,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Leflox',
      genericName: 'Levofloxacin',
      strength: '500mg',
      dosageForm: 'Tablet',
      manufacturer: 'Getz Pharma',
      stock: 350,
      minimumStock: 35,
      status: 'AVAILABLE' as const,
    },
    {
      medicineName: 'Risek',
      genericName: 'Omeprazole',
      strength: '20mg',
      dosageForm: 'Capsule',
      manufacturer: 'Getz Pharma',
      stock: 500,
      minimumStock: 50,
      status: 'AVAILABLE' as const,
    },
  ];

  for (const med of medicines) {
    await prisma.medicine.create({
      data: med,
    });
  }
  console.log(`Seeded ${medicines.length} Medicines.`);

  const tests = [
    {
      testName: 'Complete Blood Count (CBC)',
      category: 'Hematology',
      price: 600,
      status: 'AVAILABLE' as const,
      description: 'Used to evaluate your overall health and detect a wide range of disorders.',
    },
    {
      testName: 'Liver Function Test (LFT)',
      category: 'Biochemistry',
      price: 1200,
      status: 'AVAILABLE' as const,
      description: 'Blood test that gives information about the state of a patient\'s liver.',
    },
    {
      testName: 'Renal Function Test (RFT)',
      category: 'Biochemistry',
      price: 1500,
      status: 'AVAILABLE' as const,
      description: 'Test to evaluate the proper functioning of the kidneys.',
    },
    {
      testName: 'Lipid Profile',
      category: 'Biochemistry',
      price: 1800,
      status: 'AVAILABLE' as const,
      description: 'Panel of blood tests that serves as an initial screening tool for abnormalities in lipids.',
    },
    {
      testName: 'Fasting Blood Sugar (FBS)',
      category: 'Biochemistry',
      price: 250,
      status: 'AVAILABLE' as const,
      description: 'Measures blood glucose after you have not eaten for at least 8 hours.',
    },
    {
      testName: 'HbA1c',
      category: 'Biochemistry',
      price: 1400,
      status: 'AVAILABLE' as const,
      description: 'Provides information about average levels of blood glucose over the past 3 months.',
    },
    {
      testName: 'Urine Complete Examination',
      category: 'Clinical Pathology',
      price: 350,
      status: 'AVAILABLE' as const,
      description: 'Analysis of urine by physical, chemical, and microscopical means.',
    },
    {
      testName: 'Thyroid Stimulating Hormone (TSH)',
      category: 'Endocrinology',
      price: 1200,
      status: 'AVAILABLE' as const,
      description: 'Test to check for thyroid gland problems.',
    },
    {
      testName: 'Dengue NS1 Antigen',
      category: 'Serology',
      price: 1500,
      status: 'AVAILABLE' as const,
      description: 'Test to detect dengue virus infection.',
    },
    {
      testName: 'Typhidot',
      category: 'Serology',
      price: 1000,
      status: 'AVAILABLE' as const,
      description: 'Rapid serological test for the diagnosis of typhoid fever.',
    }
  ];

  for (const test of tests) {
    await prisma.test.create({
      data: test,
    });
  }
  console.log(`Seeded ${tests.length} Lab Tests.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
