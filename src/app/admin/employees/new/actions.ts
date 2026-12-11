"use server";

import { requireAdminOrSuperAdmin } from "@/lib/server-auth";
import { includesAdministrativeRole } from '@/lib/account-roles';
import prisma from "@/lib/dbConnect";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { revalidatePath } from "next/cache";

function getRolePrefix(role: string): string {
  switch (role.toUpperCase()) {
    case "SUPER_ADMIN": return "SUP";
    case "ADMIN": return "ADM";
    case "DOCTOR": return "DOC";
    case "RECEPTIONIST": return "REC";
    case "NURSE": return "NUR";
    case "PHARMACIST": return "PHA";
    case "RADIOLOGIST": return "RAD";
    case "RADIOLOGY_TECHNICIAN": return "RTE";
    case "LAB_TECHNICIAN": return "LAB";
    default: return "OTH";
  }
}

export async function createEmployeeAction(formData: FormData) {
  try {
    // 1. Enforce Server-Side Role Validation
    const session = await requireAdminOrSuperAdmin();

    // Extract basic fields
    const firstName = formData.get("firstName") as string;
    const lastName = formData.get("lastName") as string;
    const email = formData.get("email") as string;
    const phone = formData.get("phone") as string;
    const cnic = formData.get("cnic") as string;
    const gender = formData.get("gender") as string;
    const dob = formData.get("dob") as string | null;

    // Employment
    const joiningDate = formData.get("joiningDate") as string;
    const department = formData.get("department") as string;
    
    // Designation logic
    const formDesignation = formData.get("designation") as string;
    const customDesignation = formData.get("customDesignation") as string;
    let designation = formDesignation;
    if (designation === "OTHER") {
      designation = customDesignation;
    }

    // Address
    const currentAddress = formData.get("currentAddress") as string;
    const permanentAddress = formData.get("permanentAddress") as string;
    const city = formData.get("city") as string;
    const province = formData.get("province") as string;
    const postalCode = formData.get("postalCode") as string;

    // Account
    const password = formData.get("password") as string;
    const status = (formData.get("status") as string) || "ACTIVE";
    
    // Role logic
    const formRole = formData.get("role") as string;
    const customRole = formData.get("customRole") as string;
    let role = formRole || "DOCTOR";
    if (role === "OTHER") {
      role = customRole;
    }
    role = role.trim().toUpperCase();

    // Prevent ADMIN from creating SUPER_ADMIN or other ADMINs (only super-admin can do that via their own dashboard)
    if (session.user.role === "ADMIN" && includesAdministrativeRole(role)) {
      return { error: "You do not have permission to create Administrators or Super Administrators." };
    }

    // 2. Validate Required Fields
    if (!firstName || !lastName || !email || !password || !role || !phone || !cnic || !gender || !joiningDate || !department || !designation || !currentAddress || !permanentAddress || !city || !province || !postalCode) {
      return { error: "All required fields must be filled." };
    }

    // 3. Email Format Validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return { error: "Invalid email format." };
    }

    // 4. Password Strength Validation
    if (password.length < 8) return { error: "Password must be at least 8 characters long." };
    if (!/[A-Z]/.test(password)) return { error: "Password must contain an uppercase letter." };
    if (!/[a-z]/.test(password)) return { error: "Password must contain a lowercase letter." };
    if (!/[0-9]/.test(password)) return { error: "Password must contain a number." };

    // 5. Check Duplicate Email
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return { error: "An account with this email already exists." };
    }

    // 6. Hash Password (matching better-auth config)
    const hashedPassword = await bcrypt.hash(password, 10);

    // 7. Generate UUIDs and Prepared Data
    const userId = crypto.randomUUID();
    const now = new Date();
    const fullName = `${firstName} ${lastName}`.trim();
    const creatorId = session.user.id;

    // 8. Execute Database Operations in a Transaction
    await prisma.$transaction(async (tx) => {
      // 8a. Create the User (Auth record)
      await tx.user.create({
        data: {
          id: userId,
          name: fullName,
          email,
          emailVerified: true,
          role: role,
          status: status,
          createdAt: now,
          updatedAt: now,
        },
      });

      // 8b. Create the Account (Better Auth Credentials record)
      await tx.account.create({
        data: {
          id: crypto.randomUUID(),
          accountId: email,
          providerId: "credential",
          userId: userId,
          password: hashedPassword,
          createdAt: now,
          updatedAt: now,
        },
      });

      // 8c. Generate empId
      const prefix = getRolePrefix(role);
      const lastEmployee = await tx.employee.findFirst({
        where: { empId: { startsWith: `${prefix}-` } },
        orderBy: { empId: 'desc' },
      });
      
      let nextNumber = 1;
      if (lastEmployee && lastEmployee.empId) {
        const lastNumberStr = lastEmployee.empId.split('-')[1];
        if (lastNumberStr) {
          nextNumber = parseInt(lastNumberStr, 10) + 1;
        }
      }
      const newEmpId = `${prefix}-${String(nextNumber).padStart(6, '0')}`;

      // 8d. Create the Employee Profile
      await tx.employee.create({
        data: {
          id: crypto.randomUUID(),
          userId: userId,
          empId: newEmpId,
          firstName,
          lastName,
          phone,
          cnic,
          dob: dob ? new Date(dob) : null,
          gender,
          joiningDate: new Date(joiningDate),
          department,
          designation,
          currentAddress,
          permanentAddress,
          city,
          province,
          postalCode,
          createdBy: creatorId,
          createdAt: now,
          updatedAt: now,
        },
      });

      // 8e. If the role is DOCTOR, create a linked Doctor profile
      if (role === "DOCTOR") {
        await tx.doctor.create({
          data: {
            userId: userId,
            name: fullName,
            department,
          },
        });
      }
    });

    // Revalidate the users page to reflect the new user
    revalidatePath("/admin/users");
    return { success: true };
    
  } catch (error) {
    console.error("Error creating user:", error);
    return { error: "An internal server error occurred while creating the user." };
  }
}
