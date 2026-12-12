import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '@/lib/dbConnect';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';

export async function POST(request: Request) {
  const parsed = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: z.string().min(8)
    .refine(value => Buffer.byteLength(value, 'utf8') <= 72) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid invitation and password.' }, { status: 400 });
  const { token, password } = parsed.data;
  try {
    await prisma.$transaction(async tx => {
      const invitation = await tx.invitation.findUnique({ where: { token }, include: { user: true } });
      const now = new Date();
      if (!invitation || invitation.usedAt || invitation.expiresAt <= now ||
          invitation.user.status !== 'INVITED' || invitation.user.banned) {
        throw new OutpatientError('This invitation is invalid, expired or already used.', 400);
      }
      const { userId } = invitation;
      await tx.user.update({ where: { id: userId }, data: { status: 'ACTIVE', emailVerified: true, updatedAt: now } });
      await tx.account.create({ data: { id: randomUUID(), userId, providerId: 'credential', accountId: userId,
        password: await bcrypt.hash(password, 10), createdAt: now, updatedAt: now } });
      await tx.invitation.update({ where: { id: invitation.id }, data: { usedAt: now } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}
