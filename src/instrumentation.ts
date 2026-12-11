import { PHASE_PRODUCTION_BUILD } from 'next/constants';

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return;
  const [{ default: prisma }, { localFacility, facilityPeers }] = await Promise.all([
    import('@/lib/dbConnect'), import('@/lib/facility-config'),
  ]);
  const local = localFacility();
  facilityPeers();
  const row = await prisma.facilityIdentity.findUnique({ where: { id: 1 } });
  if (row?.code !== local.code && (row || process.env.HMS_FACILITY_CODE || process.env.HMS_FACILITY_PEERS)) {
    throw new Error('The database is not bound to this HMS facility. Check its database URL and run the facility setup command.');
  }
}
