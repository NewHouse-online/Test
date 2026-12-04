'use client';
import { useActionState } from 'react';
import { login } from '@/lib/actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="form">
      {state?.error && <div className="flash flash-err">{state.error}</div>}
      <label>Wachtwoord<input type="password" name="password" autoFocus required /></label>
      <button className="btn btn-primary" disabled={pending}>{pending ? 'Bezig…' : 'Inloggen'}</button>
    </form>
  );
}
