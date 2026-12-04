'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

type L = { href: string; label: string; exact?: boolean; ext?: boolean; plain?: boolean };

export function NavLinks({ links }: { links: L[] }) {
  const path = usePathname();
  return (
    <nav className="nav">
      {links.map((l) => {
        const on = l.exact ? path === l.href : path.startsWith(l.href) && l.href !== '/';
        if (l.ext) return <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label}</a>;
        if (l.plain) return <a key={l.href} href={l.href}>{l.label}</a>;
        return <Link key={l.href} href={l.href} className={on ? 'on' : ''}>{l.label}</Link>;
      })}
    </nav>
  );
}
