import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { admin } from "better-auth/plugins";
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { after } from 'next/server';
import { accountMailer, sendAccountMail } from '@/lib/account-mail';
import { includesAdministrativeRole } from '@/lib/account-roles';
import { localFacility } from '@/lib/facility-config';

import {
  ac,
  superAdminRole,
  adminRole,
  doctorRole,
  labTechnicianRole,
  imagingRole,
  pharmacistRole,
  nurseRole,
  receptionistRole,
  patientRole,
} from "@/lib/auth-ac";

const prisma = new PrismaClient();
const facility = localFacility();

const adminAccountChanges = new Set([
  '/admin/create-user', '/admin/set-role', '/admin/update-user', '/admin/set-user-password',
  '/admin/ban-user', '/admin/unban-user', '/admin/remove-user', '/admin/impersonate-user',
]);

export const auth = betterAuth({
  ...(facility.code !== 'MAIN' ? { advanced: { cookiePrefix: `hms-${facility.code.toLowerCase()}` } } : {}),
  database: prismaAdapter(prisma, {
    provider: "sqlite",
  }),

  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
    ...(accountMailer() ? {
      sendResetPassword: async ({ user, url }) => {
        after(async () => {
          try {
            await sendAccountMail(user.email, 'Reset your HMS password', 'Reset your HMS password using this link:\n' + url);
          } catch {
            console.error('HMS account recovery email delivery failed.');
          }
        });
      },
    } : {}),
    password: {
      hash: async (password) => {
        return await bcrypt.hash(password, 10);
      },
      verify: async (args: { hash: string; password: string }) => {
        return await bcrypt.compare(args.password, args.hash);
      },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email' && process.env.HMS_DEMO_MODE === '1') {
        const email = ctx.body?.email;
        if (typeof email !== 'string' || !/^[a-z0-9][a-z0-9._+-]*@hms[.]example[.]test$/i.test(email)) {
          throw new APIError('BAD_REQUEST', { message: 'Use a fictional email ending in @hms.example.test for the demo.' });
        }
      }
      if (!ctx.path || !adminAccountChanges.has(ctx.path)) return;
      const session = await getSessionFromCtx(ctx);
      if (session?.user.role !== 'ADMIN') return;

      const requestedRole = ctx.body?.role ?? ctx.body?.data?.role;
      if (includesAdministrativeRole(requestedRole)) {
        throw new APIError('FORBIDDEN', { message: 'Only a super admin can assign an administrative role.' });
      }

      const userId = ctx.body?.userId;
      if (typeof userId !== 'string') return;
      const target = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (includesAdministrativeRole(target?.role)) {
        throw new APIError('FORBIDDEN', { message: 'Only a super admin can manage administrative accounts.' });
      }
    }),
  },

  plugins: [
    admin({
      /**
       * Roles that are recognized as "admin" by the plugin.
       * Users with any of these roles can call Better Auth's admin endpoints
       * (subject to their individual role's permission set).
       */
      adminRoles: ["ADMIN", "SUPER_ADMIN"],

      /**
       * Default role assigned to newly registered users.
       */
      defaultRole: "user",

      /**
       * Access-control instance shared with auth-ac.ts.
       * Defines all resources and their allowed actions.
       */
      ac,

      /**
       * Role definitions keyed by the exact string stored in the DB.
       * All five application roles are registered here.
       */
      roles: {
        SUPER_ADMIN:    superAdminRole,
        ADMIN:          adminRole,
        DOCTOR:         doctorRole,
        LAB_TECHNICIAN: labTechnicianRole,
        RADIOLOGY_TECHNICIAN: imagingRole,
        RADIOLOGIST: imagingRole,
        PHARMACIST:     pharmacistRole,
        NURSE:          nurseRole,
        RECEPTIONIST:   receptionistRole,
        PATIENT:        patientRole,
      },
    }),
  ],
});
