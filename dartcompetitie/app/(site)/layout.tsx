import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/oswald';
import '@fontsource-variable/inter';
import './site.css';
import { getSettings } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: { default: s.club_name, template: `%s · ${s.club_name}` } };
}

export const viewport: Viewport = { themeColor: '#d1101a' };

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
