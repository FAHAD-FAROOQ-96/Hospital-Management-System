import { basename, isAbsolute } from 'node:path';

export const demoRoles = {
  admin: 'SUPER_ADMIN',
  reception: 'RECEPTIONIST',
  doctor: 'DOCTOR',
  'covering-doctor': 'DOCTOR',
  nurse: 'NURSE',
  lab: 'LAB_TECHNICIAN',
  pharmacy: 'PHARMACIST',
  patient: 'PATIENT',
};
export const demoEmail = account => account + '@hms.example.test';
export const demoId = account => 'hms-demo-' + account;

export function demoConfig(env = process.env) {
  const { HMS_DEMO_MODE: mode, HMS_DEMO_PASSWORD: password, DATABASE_URL: database } = env;
  const path = database?.startsWith('file:') ? database.slice(5) : '';
  if (mode !== '1' || !isAbsolute(path) || basename(path) !== 'hms-demo.db' || path.includes('?') || path.includes('#')) {
    throw new Error('Demo setup requires HMS_DEMO_MODE=1 and an absolute file: URL ending in hms-demo.db.');
  }
  if (!password || password.length < 16 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Set HMS_DEMO_PASSWORD to a unique password of 16 to 72 UTF-8 bytes.');
  }
  return { database, password };
}
