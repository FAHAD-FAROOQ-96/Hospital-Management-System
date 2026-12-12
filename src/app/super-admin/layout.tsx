import type { ReactNode } from 'react';
import WorkspaceShell from '@/components/workspace/WorkspaceShell';
import { localFacility } from '@/lib/facility-config';
import { requireSuperAdmin } from '@/lib/server-auth';

const groups = [
  {
    "title": "Workspace",
    "links": [
      {
        "title": "Overview",
        "href": "/super-admin/dashboard"
      },
      {
        "title": "Patient registry",
        "href": "/registry"
      },
      {
        "title": "Appointments",
        "href": "/appointments"
      },
      {
        "title": "Operations reports",
        "href": "/operations/reports"
      }
    ]
  },
  {
    "title": "Administration",
    "links": [
      {
        "title": "Manage admins",
        "href": "/super-admin/admins"
      },
      {
        "title": "Doctor availability",
        "href": "/super-admin/doctor-availability"
      },
      {
        "title": "Facilities",
        "href": "/facilities"
      }
    ]
  }
];

export default async function Layout({ children }: { children: ReactNode }) {
  const { user } = await requireSuperAdmin();
  return <WorkspaceShell title="Administration" name={user.name} facility={localFacility().name} groups={groups}>{children}</WorkspaceShell>;
}
