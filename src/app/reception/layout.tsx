import type { ReactNode } from 'react';
import WorkspaceShell from '@/components/workspace/WorkspaceShell';
import { localFacility } from '@/lib/facility-config';
import { requireReceptionist } from '@/lib/server-auth';

const groups = [
  {
    "title": "Front desk",
    "links": [
      {
        "title": "Overview",
        "href": "/reception/dashboard"
      },
      {
        "title": "Appointments",
        "href": "/reception/appointments"
      },
      {
        "title": "New appointment",
        "href": "/appointments/new"
      },
      {
        "title": "Patient registry",
        "href": "/registry"
      }
    ]
  },
  {
    "title": "Operations",
    "links": [
      {
        "title": "Billing",
        "href": "/billing"
      },
      {
        "title": "Cashier reconciliation",
        "href": "/billing/cashier"
      },
      {
        "title": "Emergency and inpatient",
        "href": "/care"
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
  const { user } = await requireReceptionist();
  return <WorkspaceShell title="Reception workspace" name={user.name} facility={localFacility().name} groups={groups}>{children}</WorkspaceShell>;
}
