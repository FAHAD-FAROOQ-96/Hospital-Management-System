import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { facilityCode, facilityPeers, localFacility } from '@/lib/facility-config';
import { OutpatientError } from '@/lib/outpatient-errors';

const id = z.int().positive();
const text = z.string().trim().min(1).max(4000);
export const handoffSchema = z.object({
  id: z.uuid(), expiresAt: z.iso.datetime(), stay: id, identity: z.uuid(),
  patient: z.object({ firstName: z.string().max(160).nullable(), lastName: z.string().max(160).nullable(),
    gender: z.string().max(120).nullable(), dateOfBirth: z.iso.date().nullable() }),
  reason: text, handoff: text,
});
export const receiptSchema = z.discriminatedUnion('decision', [
  z.object({ id: z.uuid(), decision: z.literal('ACCEPTED'), stay: id }),
  z.object({ id: z.uuid(), decision: z.literal('DECLINED'), reason: text }),
]);
export type Handoff = z.infer<typeof handoffSchema>;

export function peerFor(code: string) {
  const peer = facilityPeers().find(row => row.code === code);
  if (!peer) throw new OutpatientError('Choose a configured facility partner.', 400);
  return peer;
}

type PacketKind = 'offer' | 'receipt' | 'report';
export function sealPacket(kind: PacketKind, target: string, data: object) {
  const source = localFacility().code;
  const peer = peerFor(target);
  const header = ['hms1', kind, source, target].join('.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(peer.secret, 'base64url'), iv);
  cipher.setAAD(Buffer.from(header));
  const payload = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return [header, iv.toString('base64url'), payload.toString('base64url'), cipher.getAuthTag().toString('base64url')].join('.');
}

export function openPacket<T>(packet: string, kind: PacketKind, schema: z.ZodType<T>, direction: 'incoming' | 'own' = 'incoming') {
  try {
    const items = packet.split('.');
    const [version, type, source, target, iv, encrypted, tag] = items;
    const local = localFacility().code;
    if (items.length !== 7 || version !== 'hms1' || type !== kind || !facilityCode.safeParse(source).success ||
        !facilityCode.safeParse(target).success || (direction === 'incoming' ? target : source) !== local ||
        ![iv, encrypted, tag].every(value => /^[A-Za-z0-9_-]+$/.test(value))) throw new Error();
    const peer = peerFor(direction === 'incoming' ? source : target);
    const ivBytes = Buffer.from(iv, 'base64url'), authTag = Buffer.from(tag, 'base64url');
    if (ivBytes.length !== 12 || authTag.length !== 16) throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(peer.secret, 'base64url'), ivBytes);
    decipher.setAAD(Buffer.from(items.slice(0, 4).join('.')));
    decipher.setAuthTag(authTag);
    const payload = Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]);
    return { source, target, payload: schema.parse(JSON.parse(payload.toString('utf8'))) };
  } catch {
    throw new OutpatientError('This exchange packet is invalid or addressed to a different facility.', 400);
  }
}
