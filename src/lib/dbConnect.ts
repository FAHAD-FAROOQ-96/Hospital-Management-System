import { PrismaClient } from '@prisma/client';

/**
 * Define the PrismaClient type for the Node.js global object.
 * This ensures we have a globally typed instance during development.
 */
const globalForPrisma = global as unknown as { prisma: PrismaClient | undefined };

/**
 * Initialize Prisma Client with event/error logging.
 * The singleton pattern ensures only one connection is made,
 * preventing connection exhaustion during Next.js hot-reloads.
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Add Prisma event/error logging
    log: ['query', 'info', 'warn', 'error'],
  });

// If we are in development, persist the Prisma client to the global object
if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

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
