import { PrismaClient } from '@prisma/client';

const globalForPrisma = global as typeof global & { prisma?: PrismaClient };
const database = process.env.DATABASE_URL;
const demo = process.env.HMS_DEMO_MODE === '1';

// The demo runs on a single SQLite file. A shared connection queues transactions
// instead of letting multiple connections compete to promote reads to writes.
export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  ...(demo && database ? { datasourceUrl: database + (database.includes('?') ? '&' : '?') + 'connection_limit=1' } : {}),
  log: demo ? ['warn', 'error'] : ['query', 'info', 'warn', 'error'],
});
globalForPrisma.prisma = prisma;

/**
 * Function to explicitly test and establish the database connection.
 * Note: Prisma connects lazily by default, but this forces a connection test.
 */
export const dbConnect = async (): Promise<void> => {
  try {
    // Explicitly connect to the database
    await prisma.$connect();
    console.log('✅ Prisma connected to the database successfully.');
  } catch (error) {
    console.error('❌ Failed to connect to the database:', error);
    // Rethrow error so the calling function can handle it
    throw error;
  }
};

/**
 * Graceful shutdown handler.
 * Disconnects Prisma client on application termination.
 */
const gracefulShutdown = async (signal: string) => {
  console.log(`\n🛑 Received ${signal}, closing database connection...`);
  try {
    await prisma.$disconnect();
    console.log('✅ Prisma disconnected gracefully.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error disconnecting Prisma:', error);
    process.exit(1);
  }
};

// Register shutdown handlers
// Next.js hot reloading can trigger these multiple times, so we check if listeners exist
if (!process.listenerCount('SIGINT')) {
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}
if (!process.listenerCount('SIGTERM')) {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

export default prisma;
