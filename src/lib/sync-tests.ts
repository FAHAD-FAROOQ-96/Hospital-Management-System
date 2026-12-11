import prisma from './dbConnect';

export async function syncLaboratoryTestsToTests() {
  try {
    const labTests = await prisma.laboratoryTest.findMany();
    
    for (const lt of labTests) {
      const existingTest = await prisma.test.findFirst({
        where: { testName: lt.name },
      });
      
      const status = lt.status === 'ACTIVE' ? 'AVAILABLE' : 'NOT_AVAILABLE';
      
      if (existingTest) {
        if (
          existingTest.price !== lt.basePrice ||
          existingTest.status !== status ||
          existingTest.category !== (lt.category || 'Laboratory')
        ) {
          await prisma.test.update({
            where: { id: existingTest.id },
            data: {
              price: lt.basePrice,
              status: status as any,
              category: lt.category || 'Laboratory',
            },
          });
        }
      } else {
        await prisma.test.create({
          data: {
            testName: lt.name,
            category: lt.category || 'Laboratory',
            price: lt.basePrice,
            status: status as any,
          },
        });
      }
    }
  } catch (error) {
    console.error('Error syncing LaboratoryTest to Test:', error);
  }
}
