import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSettings } from './data';

const COOKIE = 'dc_admin';
const DAYS = 30;

async function secret(hash?: string): Promise<string> {
  // Het wachtwoord-hash zit in de sleutel: wachtwoord wijzigen = iedereen uitgelogd
  const h = hash ?? (await getSettings()).admin_password_hash;
  return (process.env.SESSION_SECRET || 'lokaal-ontwikkelen') + '|' + h;
}

function sign(payload: string, key: string): string {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

export async function createSession(passwordHash?: string): Promise<void> {
  const exp = String(Date.now() + DAYS * 86400_000);
  const token = exp + '.' + sign(exp, await secret(passwordHash));
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: DAYS * 86400 });
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = Buffer.from(sign(exp, await secret()));
  const given = Buffer.from(sig);
  return good.length === given.length && timingSafeEqual(good, given);
}

/** Gebruik in elke beheerpagina én elke server action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect('/admin/login');
}
