import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { canonicalPatientId } from '@/modules/patient/canonical-patient';
import { changeCareStay, doctorScope, type CareActor } from '@/lib/care';
import { facilityCode, facilityPeers, localFacility } from '@/lib/facility-config';
import { handoffSchema, openPacket, peerFor, receiptSchema, sealPacket } from '@/lib/facility-packets';
import { OutpatientError } from '@/lib/outpatient-errors';

const id = z.int().positive();
const text = z.string().trim().min(1).max(4000);
const packet = z.string().trim().min(1).max(25000);
const extend = () => new Date(Date.now() + 48 * 3600_000).toISOString();
export const transferChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('offer'), stay: id, target: facilityCode, reason: text, handoff: text }),
  z.object({ action: z.literal('reissue'), id: z.uuid() }),
  z.object({ action: z.literal('preview'), packet }),
  z.object({ action: z.literal('accept'), packet, patientId: id.optional(), identityVerified: z.literal(true) }),
  z.object({ action: z.literal('decline'), packet, reason: text }),
  z.object({ action: z.literal('confirm'), packet }),
]);
const name = (value?: string | null) => (value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

function localAndPeers() {
  return { facility: localFacility(), peers: facilityPeers().map(({ code, name, url }) => ({ code, name, url })) };
}

const stayInfo = { select: { id: true, patient: { select: { id: true, firstName: true, lastName: true } }, status: true } } satisfies { select: import('@prisma/client').Prisma.CareStaySelect };

export async function readTransfers(actor: CareActor, stayId?: number) {
  if (actor.role !== 'DOCTOR') throw new OutpatientError('Transfer access requires a doctor account.', 403);
  const local = localAndPeers();
  const restriction = { stay: { id: stayId, ...doctorScope(actor) } };
  const [outbound, inbound, declines] = await Promise.all([
    prisma.facilityOutbound.findMany({ where: restriction, include: { stay: stayInfo }, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.facilityInbound.findMany({ where: restriction, include: { stay: stayInfo }, orderBy: { acceptedAt: 'desc' }, take: 100 }),
    stayId ? [] : prisma.facilityDeclined.findMany({ where: { declinedById: actor.id }, orderBy: { declinedAt: 'desc' }, take: 100 }),
  ]);
  return { ...local, outbound, inbound, declines };
}

export async function writeTransfer(actor: CareActor, input: z.infer<typeof transferChange>) {
  if (actor.role !== 'DOCTOR') throw new OutpatientError('Transfers require a doctor account.', 403);
  if (input.action === 'preview') {
    const { source, payload } = openPacket(input.packet, 'offer', handoffSchema);
    if (new Date(payload.expiresAt) <= new Date()) throw new OutpatientError('Ask the sending facility to reissue the expired handoff.');
    return { source, handoff: payload, alreadyReceived: !!await prisma.facilityInbound.findUnique({ where: { id: payload.id }, select: { id: true } }) };
  }
  return prisma.$transaction(async tx => {
    if (input.action === 'offer') {
      peerFor(input.target);
      const stay = await tx.careStay.findFirst({ where: { id: input.stay, ...doctorScope(actor), endedAt: null, status: { in: ['IN_TREATMENT', 'ADMITTED'] } },
        select: { id: true, patient: { select: { id: true, firstName: true, lastName: true, gender: true, dateOfBirth: true } } } });
      if (!stay) throw new OutpatientError('Choose an active care stay assigned to you.', 404);
      const prior = await tx.facilityOutbound.findFirst({ where: { stayId: stay.id, completedAt: null, cancelledAt: null } });
      if (prior) {
        const { payload } = openPacket(prior.packet, 'offer', handoffSchema, 'own');
        if (prior.target !== input.target || payload.reason !== input.reason || payload.handoff !== input.handoff) {
          throw new OutpatientError('This stay already has a pending transfer.');
        }
        return { id: prior.id };
      }
      const identity = await tx.facilityPatientIdentity.upsert({ where: { patientId: stay.patient.id },
        create: { patientId: stay.patient.id, key: randomUUID() }, update: {} });
      const { firstName, lastName, gender, dateOfBirth } = stay.patient;
      if (!firstName || !lastName) throw new OutpatientError('Record the patient’s name in the registry before transferring.');
      const payload = handoffSchema.parse({ id: randomUUID(), expiresAt: extend(), stay: stay.id, identity: identity.key,
        patient: { firstName, lastName, gender, dateOfBirth: dateOfBirth?.toISOString().slice(0, 10) ?? null }, reason: input.reason, handoff: input.handoff });
      return tx.facilityOutbound.create({ data: { id: payload.id, stayId: stay.id, target: input.target, packet: sealPacket('offer', input.target, payload),
        offeredById: actor.id, offeredByName: actor.name }, select: { id: true } });
    }
    if (input.action === 'reissue') {
      const offer = await tx.facilityOutbound.findFirst({ where: { id: input.id, completedAt: null, cancelledAt: null, stay: { endedAt: null, ...doctorScope(actor) } } });
      if (!offer) throw new OutpatientError('Open transfer not found.', 404);
      const { payload } = openPacket(offer.packet, 'offer', handoffSchema, 'own');
      return tx.facilityOutbound.update({ where: { id: offer.id },
        data: { packet: sealPacket('offer', offer.target, { ...payload, expiresAt: extend() }) }, select: { id: true } });
    }
    if (input.action === 'confirm') {
      const { source, payload } = openPacket(input.packet, 'receipt', receiptSchema);
      const offer = await tx.facilityOutbound.findFirst({ where: { id: payload.id, target: source, stay: doctorScope(actor) }, include: { stay: { select: { endedAt: true } } } });
      if (!offer) throw new OutpatientError('Matching outbound transfer not found.', 404);
      if (payload.decision === 'DECLINED') {
        if (offer.completedAt) throw new OutpatientError('This transfer is already complete.');
        if (offer.cancelledAt) return { id: offer.id };
        await tx.facilityOutbound.update({ where: { id: offer.id }, data: { cancelledAt: new Date(), completedById: actor.id } });
        await tx.careEvent.create({ data: { stayId: offer.stayId, kind: 'FACILITY_TRANSFER_DECLINED', actorId: actor.id,
          actorName: actor.name, note: payload.reason, data: JSON.stringify({ facility: source, transferId: offer.id }) } });
        return { id: offer.id };
      }
      if (offer.cancelledAt) throw new OutpatientError('This transfer was declined.');
      if (offer.completedAt) {
        if (offer.destinationStay !== payload.stay) throw new OutpatientError('This receipt differs from the confirmed destination stay.');
        return { id: offer.id };
      }
      if (offer.stay.endedAt) throw new OutpatientError('This originating stay has already closed.');
      await changeCareStay(offer.stayId, actor, { action: 'discharge', disposition: 'REFERRED',
        note: `Transfer received by ${peerFor(source).name}.`, instructions: 'Follow the receiving care team’s handoff instructions.',
      }, { expectedId: offer.id, transaction: tx });
      return tx.facilityOutbound.update({ where: { id: offer.id },
        data: { completedAt: new Date(), completedById: actor.id, destinationStay: payload.stay }, select: { id: true } });
    }

    const { source, payload } = openPacket(input.packet, 'offer', handoffSchema);
    const previous = await tx.facilityInbound.findUnique({ where: { id: payload.id }, select: { id: true } });
    const declined = await tx.facilityDeclined.findUnique({ where: { id: payload.id }, select: { id: true } });
    if (input.action === 'decline') {
      if (previous) throw new OutpatientError('This transfer has already been accepted.');
      if (declined) return declined;
      return tx.facilityDeclined.create({ data: { id: payload.id, source, reason: input.reason, declinedById: actor.id,
        receipt: sealPacket('receipt', source, { id: payload.id, decision: 'DECLINED', reason: input.reason }) }, select: { id: true } });
    }
    if (declined) throw new OutpatientError('This transfer was declined by the receiving facility.');
    if (previous) {
      if (!await tx.facilityInbound.findFirst({ where: { id: previous.id, stay: doctorScope(actor) }, select: { id: true } })) throw new OutpatientError('Transfer already accepted by another doctor.');
      return previous;
    }
    if (new Date(payload.expiresAt) <= new Date()) throw new OutpatientError('Ask the sending facility to reissue the expired handoff.');
    const doctor = await tx.doctor.findUnique({ where: { userId: actor.id }, select: { id: true } });
    if (!doctor) throw new OutpatientError('Create your local doctor profile before receiving a transfer.');
    const existing = await tx.facilityPatientIdentity.findUnique({ where: { key: payload.identity }, select: { patientId: true } });
    const known = existing ? await canonicalPatientId(tx, existing.patientId) : null;
    const selected = input.patientId ? await canonicalPatientId(tx, input.patientId) : null;
    if ((existing && !known) || (input.patientId && !selected)) throw new OutpatientError('Local patient not found.', 404);
    if (known && selected && known !== selected) throw new OutpatientError('This transfer identity already belongs to another local patient.');
    let patientId = known ?? selected;
    if (patientId && !existing) {
      const patient = await tx.patient.findUnique({ where: { id: patientId }, select: {
        firstName: true, lastName: true, dateOfBirth: true, facilityIdentity: { select: { key: true } },
      } });
      if (!patient || patient.facilityIdentity || name(patient.firstName) !== name(payload.patient.firstName) ||
          name(patient.lastName) !== name(payload.patient.lastName) || (payload.patient.dateOfBirth && patient.dateOfBirth?.toISOString().slice(0, 10) !== payload.patient.dateOfBirth)) {
        throw new OutpatientError('The local patient does not match the supplied identity details.');
      }
    }
    if (!patientId) {
      const patient = await tx.patient.create({ data: { ...payload.patient, dateOfBirth: payload.patient.dateOfBirth ? new Date(payload.patient.dateOfBirth + 'T00:00:00.000Z') : null },
        select: { id: true } });
      patientId = patient.id;
    }
    if (!existing) await tx.facilityPatientIdentity.create({ data: { patientId, key: payload.identity } });
    if (await tx.careStay.findFirst({ where: { patientId, endedAt: null }, select: { id: true } })) throw new OutpatientError('This patient already has an open local care stay.');
    const stay = await tx.careStay.create({ data: { patientId, doctorId: doctor.id, source: 'DIRECT', arrivalReason: payload.reason,
      events: { create: [
        { kind: 'ARRIVAL', actorId: actor.id, actorName: actor.name, data: JSON.stringify({ doctorId: doctor.id }) },
        { kind: 'FACILITY_TRANSFER_RECEIVED', actorId: actor.id, actorName: actor.name, note: payload.handoff, data: JSON.stringify({ facility: source, transferId: payload.id }) },
      ] },
    }, select: { id: true } });
    return tx.facilityInbound.create({ data: { id: payload.id, stayId: stay.id, source, sourceStay: payload.stay, handoff: payload.handoff,
      acceptedById: actor.id, acceptedByName: actor.name, receipt: sealPacket('receipt', source, { id: payload.id, decision: 'ACCEPTED', stay: stay.id }),
    }, select: { id: true } });
  });
}
