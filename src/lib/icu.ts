import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/dbConnect';
import { doctorScope, type CareActor } from '@/lib/care';
import { OutpatientError } from '@/lib/outpatient-errors';
import { icuFields, type IcuMeasurements } from '@/lib/icu-fields';

export const icuClinicalRoles = ['DOCTOR', 'NURSE'] as const;
const measured = z.object(Object.fromEntries(icuFields.map(({ key, max, step }) =>
  [key, (step === 1 ? z.int() : z.number()).min(0).max(max).optional()],
)) as Record<keyof IcuMeasurements, z.ZodOptional<z.ZodNumber>>).strict()
  .refine(v => (v.systolic === undefined) === (v.diastolic === undefined), 'Enter both blood pressure measurements.')
  .refine(v => v.systolic === undefined || v.diastolic === undefined || v.systolic >= v.diastolic, 'Check the blood pressure values.');
const text = z.string().trim().max(4000);
export const icuChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('observe'), observedAt: z.iso.datetime({ offset: true }).optional(), measurements: measured,
    support: text.optional(), notes: text.optional(), escalation: text.optional(), requestKey: z.uuid() })
    .refine(v => Object.keys(v.measurements).length > 0 || v.support || v.notes || v.escalation, 'Enter measurements or a monitoring note.'),
  z.object({ action: z.literal('acknowledge'), observationId: z.int().positive(), note: text.min(1) }),
]);

const acknowledgement = { select: { actorName: true, note: true, recordedAt: true } } satisfies Prisma.IcuAcknowledgementDefaultArgs;
const summary = { id: true, startedAt: true, endedAt: true, disposition: true } satisfies Prisma.IcuEpisodeSelect;
const stayFields = { id: true, endedAt: true, patient: { select: { id: true, firstName: true, lastName: true } },
  occupancy: { select: { bed: { select: { label: true, ward: { select: { name: true, kind: true } } } } } } } satisfies Prisma.CareStaySelect;

function requireClinical(actor: CareActor) {
  if (!icuClinicalRoles.some(role => role === actor.role)) throw new OutpatientError('ICU chart access requires clinical staff.', 403);
}

export async function readIcu(stayId: number, actor: CareActor, episodeId?: number, page = 1) {
  requireClinical(actor);
  const stay = await prisma.careStay.findFirst({ where: { id: stayId, ...doctorScope(actor) }, select: stayFields });
  if (!stay) throw new OutpatientError('Care episode not found.', 404);
  const episodes = await prisma.icuEpisode.findMany({ where: { stayId }, select: summary, orderBy: { id: 'desc' } });
  const episode = episodeId ? episodes.find(row => row.id === episodeId) : episodes[0];
  if (episodeId && !episode) throw new OutpatientError('ICU admission not found.', 404);
  const size = 30;
  const [observations, count, alerts] = episode ? await Promise.all([
    prisma.icuObservation.findMany({ where: { episodeId: episode.id }, orderBy: [{ observedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * size, take: size,
      select: { id: true, observedAt: true, recordedAt: true, actorName: true, measurements: true, support: true, notes: true, escalation: true, acknowledgement } }),
    prisma.icuObservation.count({ where: { episodeId: episode.id } }),
    prisma.icuObservation.findMany({ where: { episodeId: episode.id, escalation: { not: null }, acknowledgement: null },
      orderBy: { id: 'desc' }, select: { id: true, observedAt: true, actorName: true, escalation: true } }),
  ]) : [[], 0, []] as const;
  return { stay, episodes, episode: episode ?? null, page, pages: Math.max(1, Math.ceil(count / size)), alerts,
    observations: observations.map(row => ({ ...row, measurements: JSON.parse(row.measurements) as IcuMeasurements })) };
}

export async function changeIcu(stayId: number, actor: CareActor, input: z.infer<typeof icuChange>) {
  requireClinical(actor);
  if (input.action === 'acknowledge' && actor.role !== 'DOCTOR') throw new OutpatientError('The attending doctor acknowledges ICU escalations.', 403);
  return prisma.$transaction(async tx => {
    const stay = await tx.careStay.findFirst({ where: { id: stayId, ...doctorScope(actor) },
      select: { ...stayFields, status: true } });
    if (!stay) throw new OutpatientError('Care episode not found.', 404);
    const author = { actorId: actor.id, actorName: actor.name };
    if (input.action === 'acknowledge') {
      const observation = await tx.icuObservation.findFirst({ where: { id: input.observationId, episode: { stayId }, escalation: { not: null } },
        select: { id: true, acknowledgement: true } });
      if (!observation) throw new OutpatientError('ICU escalation not found.', 404);
      if (observation.acknowledgement) {
        if (observation.acknowledgement.actorId === actor.id && observation.acknowledgement.note === input.note) return { id: observation.id };
        throw new OutpatientError('This escalation has already been acknowledged.');
      }
      await tx.icuAcknowledgement.create({ data: { observationId: observation.id, ...author, note: input.note } });
      return { id: observation.id };
    }
    const observedAt = input.observedAt ? new Date(input.observedAt) : new Date();
    const data = { observedAt, measurements: JSON.stringify(input.measurements),
      support: input.support || null, notes: input.notes || null, escalation: input.escalation || null };
    const prior = await tx.icuObservation.findUnique({ where: { requestKey: input.requestKey }, include: { episode: { select: { stayId: true } } } });
    if (prior) {
      if (prior.actorId !== actor.id || prior.episode.stayId !== stayId || (input.observedAt && prior.observedAt.getTime() !== observedAt.getTime()) ||
        prior.measurements !== data.measurements || prior.support !== data.support || prior.notes !== data.notes || prior.escalation !== data.escalation) {
        throw new OutpatientError('This observation request key is already in use.');
      }
      return { id: prior.id };
    }
    const episode = await tx.icuEpisode.findFirst({ where: { stayId, endedAt: null }, select: summary });
    if (!episode || stay.endedAt || stay.status !== 'ADMITTED' || stay.occupancy?.bed.ward.kind !== 'ICU') {
      throw new OutpatientError('A current ICU admission is required to add monitoring observations.');
    }
    if (observedAt > new Date() || observedAt < episode.startedAt) {
      throw new OutpatientError('Enter a measurement time within the current ICU admission.', 400);
    }
    return tx.icuObservation.create({ data: { ...data, ...author, episodeId: episode.id, requestKey: input.requestKey }, select: { id: true } });
  });
}
