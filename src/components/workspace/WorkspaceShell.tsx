'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Brand from './Brand';
import LogoutButton from '@/components/LogoutButton';

export type NavGroup = { title: string; links: { href: string; title: string }[] };
export default function WorkspaceShell({ title, name, facility, groups, children, compact = false }: {
  title: string; name: string; facility: string; groups: NavGroup[]; children: ReactNode; compact?: boolean;
}) {
  const path = usePathname();
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || 'H';
  function navigation() {
    return <nav aria-label={title} className="hms-navigation">{groups.map(group => <section key={group.title}>
      <h2>{group.title}</h2>
      {group.links.map(link => <Link key={link.href} href={link.href} aria-current={path === link.href ? 'page' : undefined}>
        <span>{link.title}</span>{path === link.href && <span aria-hidden="true">•</span>}
      </Link>)}
    </section>)}</nav>;
  }
  return <div className={compact ? "hms-shell hms-department" : "hms-shell"}>
    <a className="hms-skip" href="#workspace-content">Skip to content</a>
    <aside className="hms-sidebar no-print">
      <Brand /><p className="hms-facility">{facility}</p>
      {navigation()}
      <div className="hms-sidebar-footer"><LogoutButton className="hms-signout" /></div>
    </aside>
    <div className="hms-shell-main">
      <header className="hms-topbar no-print">
        <details className="hms-mobile-nav" key={path}><summary>Menu</summary><div className="hms-mobile-menu">
          <Brand />{navigation()}<LogoutButton className="hms-signout" />
        </div></details>
        <span className="hms-workspace-title">{title}</span>
        <div className="hms-user"><span aria-hidden="true">{initials}</span><b>{name}</b></div>
      </header>
      {compact ? <div id="workspace-content" tabIndex={-1}>{children}</div> : <main id="workspace-content" tabIndex={-1}>{children}</main>}
    </div>
  </div>;
}
