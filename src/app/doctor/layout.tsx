import type { ReactNode } from 'react';
import WorkspaceShell from '@/components/workspace/WorkspaceShell';
import { localFacility } from '@/lib/facility-config';
import { requireDoctor } from '@/lib/server-auth';

const groups = [
  {
    "title": "Clinic",
    "links": [
      {
        "title": "Overview",
        "href": "/doctor/dashboard"
      },
      {
        "title": "Appointments",
        "href": "/doctor/appointments"
      },
      {
        "title": "New prescription",
        "href": "/prescriptions/new"
      }
    ]
  },
  {
    "title": "Departments",
    "links": [
      {
        "title": "Emergency and inpatient",
        "href": "/care"
      },
      {
        "title": "Radiology",
        "href": "/radiology"
      },
      {
        "title": "Operating theatre",
        "href": "/theatre"
      },
      {
        "title": "Maternity",
        "href": "/maternity"
      },
      {
        "title": "Blood bank",
        "href": "/blood-bank"
      }
    ]
  },
  {
    "title": "Staff",
    "links": [
      {
        "title": "Facility transfers",
        "href": "/facilities/transfers"
      },
      {
        "title": "My roster",
        "href": "/operations/roster"
      },
      {
        "title": "Report an incident",
        "href": "/operations/incidents"
      }
    ]
  }
];

export default async function Layout({ children }: { children: ReactNode }) {
  const { user } = await requireDoctor();
  return <WorkspaceShell title="Clinical workspace" name={user.name} facility={localFacility().name} groups={groups}>{children}</WorkspaceShell>;
}
