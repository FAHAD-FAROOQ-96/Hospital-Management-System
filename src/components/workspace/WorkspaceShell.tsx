'use client';

import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import Brand from './Brand';
import LogoutButton from '@/components/LogoutButton';

export type NavItem = { title: string; href?: string; also?: string[]; children?: NavItem[] };

function activeLink(items: NavItem[], path: string, query: URLSearchParams) {
  let best = { href: '', score: 0 };
  function visit(nodes: NavItem[]) {
    for (const { href, also, children } of nodes) {
      if (children) visit(children);
      if (!href) continue;
      const [target, filter] = href.split('?');
      const params = [...new URLSearchParams(filter)];
      if (!params.every(([key, value]) => query.get(key) === value)) continue;
      const score = (path === target ? 1000 : path.startsWith(target + '/') ? 100 : 0) + target.length + 50 * params.length;
      const routeMatches = path === target || path.startsWith(target + '/');
      const aliasMatches = also?.some(alias => path === alias || path.startsWith(alias + '/'));
      if ((routeMatches || aliasMatches) && (routeMatches ? score : 500) > best.score) {
        best = { href, score: routeMatches ? score : 500 };
      }
    }
  }
  visit(items);
  return best.href;
}

function contains(items: NavItem[], href: string): boolean {
  return !!href && items.some(item => item.href === href || (item.children && contains(item.children, href)));
}

function Navigation({ items, onNavigate, name }: { items: NavItem[]; onNavigate?: () => void; name: string }) {
  const id = useId();
  const path = usePathname();
  const search = useSearchParams().toString();
  const location = path + '?' + search;
  const active = activeLink(items, path, new URLSearchParams(search));
  const [disclosures, setDisclosures] = useState<Record<string, { open: boolean; location: string }>>({});

  function render(nodes: NavItem[], parent = '', listId?: string) {
    return <ul id={listId}>{nodes.map((item, index) => {
      const key = parent + '/' + item.title;
      if (!item.children) return <li key={key}><Link href={item.href!} aria-current={active === item.href ? 'page' : undefined}
        onClick={onNavigate} prefetch={false}>{item.title}</Link></li>;
      const groupId = (listId || id) + '-' + index;
      const containsActive = contains(item.children, active);
      const previous = disclosures[key];
      const open = Boolean(previous?.open || (containsActive && previous?.location !== location));
      return <li className="hms-nav-branch" data-active={containsActive || undefined} key={key}>
        <button type="button" aria-expanded={open} aria-controls={open ? groupId : undefined} onClick={() => {
          setDisclosures(current => ({ ...current, [key]: { open: !open, location } }));
        }}>{item.title}<span className="hms-chevron" aria-hidden="true" /></button>
        {open && render(item.children, key, groupId)}
      </li>;
    })}</ul>;
  }

  return <nav aria-label={name} className="hms-navigation">{render(items)}</nav>;
}

export default function WorkspaceShell({ name, facility, items, children }: {
  name: string; facility: string; items: NavItem[]; children: ReactNode;
}) {
  const path = usePathname();
  const mobile = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (mobile.current) mobile.current.open = false;
  }, [path]);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || 'H';
  return <div className="hms-shell hms-department">
    <a className="hms-skip" href="#workspace-content">Skip to content</a>
    <aside className="hms-sidebar no-print">
      <div className="hms-sidebar-brand"><Brand /><p className="hms-facility">{facility}</p></div>
      <Suspense><Navigation items={items} name="Hospital navigation" /></Suspense>
      <div className="hms-sidebar-footer"><LogoutButton className="hms-signout" /></div>
    </aside>
    <div className="hms-shell-main">
      <header className="hms-topbar no-print">
        <details className="hms-mobile-nav" ref={mobile}><summary>Menu</summary><div className="hms-mobile-menu">
          <Brand /><Suspense><Navigation items={items} name="Mobile hospital navigation" onNavigate={() => { if (mobile.current) mobile.current.open = false; }} /></Suspense>
          <LogoutButton className="hms-signout" />
        </div></details>
        <span className="hms-workspace-title">Hospital workspace</span>
        <div className="hms-user"><span aria-hidden="true">{initials}</span><b>{name}</b></div>
      </header>
      <div id="workspace-content" tabIndex={-1}>{children}</div>
    </div>
  </div>;
}
