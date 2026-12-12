import type { ReactNode } from 'react';
import WorkspaceShell from '@/components/workspace/WorkspaceShell';
import { localFacility } from '@/lib/facility-config';
import { requireAdmin } from '@/lib/server-auth';

const groups = [
  {
    "title": "Workspace",
    "links": [
      {
        "title": "Overview",
        "href": "/admin/dashboard"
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
        "title": "User management",
        "href": "/admin/users"
      },
      {
        "title": "Create employee",
        "href": "/admin/employees/new"
      },
      {
        "title": "Doctor availability",
        "href": "/admin/doctor-availability"
      },
      {
        "title": "Appointment fees",
        "href": "/admin/appointment-fees"
      },
      {
        "title": "Facilities",
        "href": "/facilities"
      }
    ]
  }
];

export default async function Layout({ children }: { children: ReactNode }) {
  const { user } = await requireAdmin();
  return <WorkspaceShell title="Administration" name={user.name} facility={localFacility().name} groups={groups}>{children}</WorkspaceShell>;
}
