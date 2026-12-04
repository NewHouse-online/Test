import Link from 'next/link';
import { Suspense } from 'react';
import { getSettings } from '@/lib/data';
import { isAdmin } from '@/lib/auth';
import { Flash } from './client';
import { NavLinks } from './nav';

export async function Shell({ admin, children }: { admin: boolean; children: React.ReactNode }) {
  const s = await getSettings();
  const loggedIn = await isAdmin();
  const links = admin
    ? loggedIn
      ? [
          { href: '/admin', label: 'Speeldagen', exact: true },
          { href: '/admin/spelers', label: 'Spelers' },
          { href: '/admin/excel', label: 'Excel' },
          { href: '/admin/instellingen', label: 'Instellingen' },
          { href: '/', label: 'Openbare stand ↗', ext: true },
          { href: '/tv', label: 'TV ↗', ext: true },
          { href: '/api/logout', label: 'Uitloggen', plain: true },
        ]
      : [{ href: '/', label: 'Openbare stand' }]
    : [
        { href: '/', label: 'Stand', exact: true },
        { href: '/uitslagen', label: 'Uitslagen' },
      ];
  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <Link className="brand" href={admin ? '/admin' : '/'}>
            <span className="brand-mark" aria-hidden="true" />
            <span><strong>{s.club_name}</strong><small>{s.competition_name}{admin ? ' · beheer' : ''}</small></span>
          </Link>
          <NavLinks links={links} />
        </div>
      </header>
      <main className="wrap anim">
        <Suspense fallback={null}><Flash /></Suspense>
        {children}
      </main>
      <footer className="foot wrap">
        <span>{s.club_name}</span>
        {!admin && <Link href="/admin">Beheer</Link>}
      </footer>
    </>
  );
}
