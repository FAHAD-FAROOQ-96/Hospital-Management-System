import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError } from '@/lib/outpatient-errors';
import { computeFlag, isValidResultValue } from '@/lib/lab-result-flag';
import type { ResultType } from '@/types/lab-template.types';
import { recordSpecimen, specimenIdentifier } from '@/lib/lab-specimen';

export const labChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('collect'), identifier: specimenIdentifier.optional() }),
  z.object({ action: z.literal('start') }),
  z.object({ action: z.enum(['draft', 'release']), values: z.array(z.object({ parameterId: z.string(), value: z.string().max(4000) })).max(500),
    resultNotes: z.string().trim().max(10000), followUpDate: z.iso.date().nullish(), discountPercent: z.number().min(0).max(100).nullish() }),
]);

export async function changeLabOrder(id: number, actorId: string, input: z.infer<typeof labChange>) {
  return prisma.$transaction(async tx => {
    const order = await tx.labTestRequest.findUnique({ where: { id }, include: { referral: true, result: { include: { parameters: true } }, laboratoryTest: { include: { parameters: { orderBy: { displayOrder: 'asc' } }, discountRules: true } } } });
    if (!order) throw new OutpatientError('Lab order not found.', 404);
    if (order.referral && order.referral.status !== 'CANCELLED') throw new OutpatientError('This order is handled in External lab orders.');
    if (input.action === 'collect' || input.action === 'start') {
      const collect = input.action === 'collect';
      if (order.status !== (collect ? 'PENDING' : 'SAMPLE_COLLECTED')) throw new OutpatientError('The order has already moved to another stage.');
      if (collect) await recordSpecimen(tx, id, actorId, input.identifier);
      return tx.labTestRequest.update({ where: { id }, data: collect ? { status: 'SAMPLE_COLLECTED', sampleCollectedAt: new Date() } : { status: 'IN_PROGRESS' }, include: { specimen: true } });
    }
    if (order.status !== 'IN_PROGRESS') throw new OutpatientError('Start processing the sample before recording results. Released results are locked.');
    const template = order.templateSnapshot ? JSON.parse(order.templateSnapshot) as typeof order.laboratoryTest : order.laboratoryTest;
    const parameters = template?.parameters ?? [];
    const values = new Map(input.values.map(item => [item.parameterId, item.value.trim()]));
    const release = input.action === 'release';
    if (values.size !== input.values.length || [...values.keys()].some(key => !parameters.some(p => p.id === key))) throw new OutpatientError('The result parameters do not match this order.', 400);
    for (const parameter of parameters) {
      const value = values.get(parameter.id) ?? '';
      if ((value && !isValidResultValue(parameter.resultType as ResultType, value, parameter.options)) || (release && parameter.required && !value)) {
        throw new OutpatientError(`Enter a valid result for ${parameter.name}.`, 400);
      }
    }
    if (release && ![...values.values()].some(Boolean) && !input.resultNotes && !order.result?.parameters.length) {
      throw new OutpatientError('Enter a result before releasing the report.', 400);
    }
    const discount = input.discountPercent ?? null;
    if (discount !== null && (!template?.allowDiscount || !template.discountRules.some(rule => rule.percent === discount))) {
      throw new OutpatientError('Choose an approved discount for this test.', 400);
    }
    const base = order.basePriceAtRequest;
    const discountAmount = base === null ? null : Math.round(base * (discount ?? 0)) / 100;
    const rows = [];
    for (const parameter of parameters) {
      const value = values.get(parameter.id);
      if (value === undefined && !release) continue;
      const flag = computeFlag({ ...parameter, resultType: parameter.resultType as ResultType, value: value ?? '' });
      const where = { labTestRequestId: id, parameterId: parameter.id };
      if (value) {
        await tx.testResultValue.upsert({ where: { labTestRequestId_parameterId: where }, create: { ...where, value, flag, enteredById: actorId }, update: { value, flag, enteredById: actorId } });
      } else await tx.testResultValue.deleteMany({ where });
      rows.push({ parameterName: parameter.name, unit: parameter.unit, referenceRange: parameter.referenceRange, value: value || null, flag,
        resultType: parameter.resultType, options: parameter.options, required: parameter.required });
    }
    const legacyRows = (order.result?.parameters ?? []).map(p => ({ parameterName: p.parameterName, unit: p.unit, referenceRange: p.referenceRange, value: String(p.resultValue), flag: p.flag }));
    return tx.labTestRequest.update({ where: { id }, data: {
      resultNotes: input.resultNotes,
      followUpDate: input.followUpDate ? new Date(input.followUpDate) : null,
      discountPercent: discount, discountAmount, finalPrice: base === null ? null : base - (discountAmount ?? 0),
      ...(release ? { status: 'COMPLETED', resultDate: new Date(), completedAt: new Date(), releasedById: actorId,
        releasedReport: JSON.stringify({ name: template?.name ?? order.testName, rows: rows.length ? rows : legacyRows }) } : {}),
    } });
  });
}
