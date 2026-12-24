import { useCallback, useState, type FormEvent } from 'react';

const TOKEN_KEY = 'baatra-admin-token';

const text = {
  signIn: 'כניסה',
  code: 'קוד גישה',
  unauthorized: 'יש להזין קוד גישה',
  forbidden: 'אין הרשאה',
};

export type Refusal = 'unauthorized' | 'forbidden';

export const isRefusal = (kind: string): kind is Refusal => kind === 'unauthorized' || kind === 'forbidden';

/** The access code of this browser tab. The server decides if it is valid; a refused code is removed. */
export function useAccessCode() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  function signIn(code: string) {
    if (!code) return setRefusal('unauthorized');
    sessionStorage.setItem(TOKEN_KEY, code);
    setRefusal(null);
    setToken(code);
  }

  const refuse = useCallback((kind: Refusal) => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setRefusal(kind);
  }, []);

  return { token, refusal, signIn, refuse };
}

export function SignIn({ refusal, onSubmit }: { refusal: Refusal | null; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    setCode('');
    onSubmit(code.trim());
  }

  return (
    <form className="lm-form" onSubmit={submit} aria-labelledby="lm-sign-in-title">
      <h1 id="lm-sign-in-title" className="lm-title">{text.signIn}</h1>
      <div className="lm-field">
        <label className="lm-label" htmlFor="lm-code">{text.code}</label>
        <input
          id="lm-code" className="lm-control lm-ltr" type="password" autoComplete="off" value={code}
          aria-invalid={refusal !== null} onChange={event => setCode(event.target.value)}
        />
      </div>
      {refusal && <p className="lm-error" role="alert">{text[refusal]}</p>}
      <button type="submit" className="lm-submit">{text.signIn}</button>
    </form>
  );
}
