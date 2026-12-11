import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { authorizeRoleApi } from "@/lib/server-auth";
import { includesAdministrativeRole } from '@/lib/account-roles';

const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const { denied, user } = await authorizeRoleApi("SUPER_ADMIN", "ADMIN");
    if (denied) return denied;

    const { email, name, role } = await request.json();

    if (!email || !name || !role) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!['DOCTOR', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'RADIOLOGY_TECHNICIAN', 'RADIOLOGIST', 'PHARMACIST', 'NURSE', 'PATIENT', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
      return NextResponse.json({ error: 'Invalid account role.' }, { status: 400 });
    }
    if (user.role === 'ADMIN' && includesAdministrativeRole(role)) {
      return NextResponse.json({ error: 'Only a super admin can invite an administrator.' }, { status: 403 });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 });
    }

    // Create the User in Prisma (no Account yet)
    const userId = crypto.randomUUID();
    const newUser = await prisma.user.create({
      data: {
        id: userId,
        name,
        email,
        emailVerified: false,
        role,
        status: "INVITED",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create Invitation Token
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const invitation = await prisma.invitation.create({
      data: {
        token,
        userId: newUser.id,
        expiresAt,
      },
    });

    // Simulate sending email
    const inviteLink = new URL(`/invite/${token}`, process.env.BETTER_AUTH_URL || new URL(request.url).origin).toString();
    
    console.log("=========================================");
    console.log("📧 INVITATION EMAIL SENT");
    console.log(`To: ${name} <${email}>`);
    console.log(`Role: ${role}`);
    console.log(`Link: ${inviteLink}`);
    console.log("=========================================");

    return NextResponse.json({ success: true, user: newUser, token });
  } catch (error: any) {
    console.error("Invite Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
