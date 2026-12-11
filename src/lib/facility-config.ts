import { z } from 'zod';

export const facilityCode = z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_-]{1,19}$/);
const peer = z.object({
  code: facilityCode, name: z.string().trim().min(1).max(100), url: z.url().refine(value => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash && url.pathname === '/' &&
      (url.protocol === 'https:' || url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  }),
  secret: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
const peersSchema = z.array(peer).max(30);

export function localFacility() {
  return { code: facilityCode.parse(process.env.HMS_FACILITY_CODE || 'MAIN'),
    name: z.string().trim().min(1).max(100).parse(process.env.HMS_FACILITY_NAME || 'Main Hospital') };
}

export function facilityPeers() {
  const local = localFacility().code;
  const peers = peersSchema.parse(JSON.parse(process.env.HMS_FACILITY_PEERS || '[]'));
  if (peers.some(row => row.code === local) || new Set(peers.map(row => row.code)).size !== peers.length ||
      new Set(peers.map(row => row.secret)).size !== peers.length) {
    throw new Error('Facility peer codes and exchange keys must be unique, and peer codes cannot include this facility.');
  }
  return peers;
}
