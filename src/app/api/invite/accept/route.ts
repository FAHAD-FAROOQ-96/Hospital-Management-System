import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const { token, password } = await request.json();

    if (!token || !password) {
      return NextResponse.json({ error: "Missing token or password" }, { status: 400 });
    }

    // Find valid invitation
    const invitation = await prisma.invitation.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!invitation) {
      return NextResponse.json({ error: "Invalid invitation link" }, { status: 400 });
    }

    if (invitation.usedAt) {
      return NextResponse.json({ error: "Invitation has already been used" }, { status: 400 });
    }

    if (new Date() > invitation.expiresAt) {
      return NextResponse.json({ error: "Invitation has expired" }, { status: 400 });
    }

    if (!invitation.user) {
      return NextResponse.json({ error: "Associated user not found" }, { status: 404 });
    }

    // Hash password with bcryptjs
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create the Account record for Better-Auth
    // Better auth uses 'credential' provider and the email as accountId
    await prisma.account.create({
      data: {
        id: crypto.randomUUID(),
        userId: invitation.userId,
        providerId: "credential",
        accountId: invitation.user.email,
        password: hashedPassword,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Update user status and mark invitation as used
    await prisma.$transaction([
      prisma.user.update({
        where: { id: invitation.userId },
        data: {
          status: "ACTIVE",
          emailVerified: true,
          updatedAt: new Date(),
        },
      }),
      prisma.invitation.update({
        where: { id: invitation.id },
        data: {
          usedAt: new Date(),
        },
      }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Accept Invite Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
