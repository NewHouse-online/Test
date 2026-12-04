import '@fontsource-variable/oswald';
import '@fontsource-variable/inter';
import './tv.css';

export const dynamic = 'force-dynamic';

export default function TvLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
