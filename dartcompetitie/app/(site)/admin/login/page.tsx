import { getSettings } from '@/lib/data';
import { LoginForm } from './form';

export const metadata = { title: 'Inloggen' };

export default async function LoginPage() {
  const s = await getSettings();
  return (
    <section className="card narrow">
      <h1>Beheer inloggen</h1>
      <LoginForm />
      {s.admin_password_default && <p className="muted small">Eerste keer? Het standaardwachtwoord is <code>darts</code>. Wijzig dit direct bij Instellingen.</p>}
    </section>
  );
}
