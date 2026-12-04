'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

/** Ververst de server-data elke X seconden (zonder de pagina te herladen). */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, Math.max(5, seconds) * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

/** Meldingen via ?msg=...&t=ok|err|warn (gezet door server actions). */
export function Flash() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const msg = sp.get('msg');
  const type = sp.get('t') || 'ok';
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    setShown(msg);
    // parameter uit de adresbalk halen, melding blijft staan
    const rest = new URLSearchParams(sp.toString());
    rest.delete('msg'); rest.delete('t');
    router.replace(pathname + (rest.size ? '?' + rest : '') + window.location.hash, { scroll: false });
  }, [msg]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = msg ?? shown;
  if (!text) return null;
  return <div className={`flash flash-${type}`}>{text}</div>;
}

/** Submitknop die eerst om bevestiging vraagt. */
export function ConfirmButton({ message, className, children, name, value }: { message: string; className?: string; children: React.ReactNode; name?: string; value?: string }) {
  return (
    <button className={className} name={name} value={value} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}

/** Getal telt op bij het laden. */
export function CountUp({ value }: { value: number }) {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (!value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0; let t0 = 0;
    const step = (ts: number) => {
      if (!t0) t0 = ts;
      const p = Math.min(1, (ts - t0) / 1100);
      setV(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    setV(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{v}</>;
}

export function PrintButton() {
  return <button type="button" className="btn" onClick={() => window.print()}>🖨 Afdrukken</button>;
}
