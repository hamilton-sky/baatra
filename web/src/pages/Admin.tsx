import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AdminListing, AdminQueueItem } from '../../../shared/moderation';
import { approveListing, getImage, getListing, getQueue, rejectListing, type Result } from '../admin/admin-api';
import { ZeroResults } from '../admin/ZeroResults';
import { categoryLabels } from '../categories';
import '../moderation.css';
import '../admin/admin.css';

const TOKEN_KEY = 'baatra-admin-token';

const text = {
  title: 'ממתינים לאישור',
  signIn: 'כניסה',
  code: 'קוד גישה',
  unauthorized: 'יש להזין קוד גישה',
  forbidden: 'אין הרשאה',
  empty: 'אין רישומים ממתינים',
  loading: 'טוענים…',
  hasImage: 'יש תמונה',
  detail: 'פרטי הרישום',
  image: 'תמונת העסק',
  approve: 'אישור',
  reject: 'דחייה',
  reason: 'סיבת הדחייה',
  reasonRequired: 'יש להזין סיבת דחייה',
  approved: 'הרישום אושר',
  rejected: 'הרישום נדחה',
  conflict: 'הרישום כבר טופל. רשימת הממתינים עודכנה',
  loadFailed: 'לא הצלחנו לטעון את הנתונים. נסו שוב',
  actionFailed: 'לא הצלחנו לשמור את ההחלטה. נסו שוב',
};

// Fixed to Israel so the shown time does not depend on the browser's own time zone; h23 keeps midnight at 00.
const timeFormat = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jerusalem' });

type Notice = { tone: 'status' | 'alert'; text: string };
type Refusal = 'unauthorized' | 'forbidden';

const isRefusal = (kind: string): kind is Refusal => kind === 'unauthorized' || kind === 'forbidden';

function Detail({ token, id, onRefused, onDecided, onConflict }: {
  token: string;
  id: string;
  onRefused: (kind: Refusal) => void;
  onDecided: (notice: string) => void;
  onConflict: () => void;
}) {
  const [listing, setListing] = useState<AdminListing | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reasonMissing, setReasonMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    void (async () => {
      const found = await getListing(token, id);
      if (cancelled) return;
      if (found.kind !== 'ok') {
        if (isRefusal(found.kind)) onRefused(found.kind);
        else setError(text.loadFailed);
        return;
      }
      setListing(found.value);
      if (!found.value.hasImage) return;
      const bytes = await getImage(token, id);
      if (bytes.kind !== 'ok') return;
      if (cancelled) URL.revokeObjectURL(bytes.value);
      else {
        url = bytes.value;
        setImage(url);
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, id, onRefused]);

  async function decide(action: Promise<Result<undefined>>, done: string) {
    setBusy(true);
    setError(null);
    const result = await action;
    if (result.kind === 'ok') return onDecided(done);
    setBusy(false);
    if (isRefusal(result.kind)) onRefused(result.kind);
    else if (result.kind === 'conflict') onConflict();
    else setError(text.actionFailed);
  }

  function rejectWithReason() {
    const trimmed = reason.trim();
    setReasonMissing(trimmed === '');
    if (trimmed !== '') void decide(rejectListing(token, id, trimmed), text.rejected);
  }

  return (
    <section className="lm-admin-detail" aria-labelledby="lm-detail-title">
      <h2 id="lm-detail-title">{text.detail}</h2>
      {error && <p className="lm-error" role="alert">{error}</p>}
      {!listing && !error && <p>{text.loading}</p>}
      {listing && (
        <>
          {image && <img className="lm-image" src={image} alt={text.image} loading="lazy" />}
          <dl className="lm-fields">
            <dt>שם העסק</dt><dd>{listing.name}</dd>
            <dt>קטגוריה</dt><dd>{categoryLabels[listing.category]}</dd>
            <dt>עיר</dt><dd>{listing.cityName}</dd>
            <dt>שכונה</dt><dd>{listing.neighborhood}</dd>
            <dt>טלפון העסק</dt><dd><bdi dir="ltr">{listing.phone}</bdi></dd>
            <dt>טלפון לעדכונים בוואטסאפ</dt><dd><bdi dir="ltr">{listing.submitterPhone}</bdi></dd>
            <dt>שעת פתיחה</dt><dd><bdi dir="ltr">{listing.opens}</bdi></dd>
            <dt>שעת סגירה</dt><dd><bdi dir="ltr">{listing.closes}</bdi></dd>
            <dt>סגירה בערב שבת</dt><dd>{listing.fridayOffsetMinutes} דקות לפני השקיעה</dd>
          </dl>
          <div className="lm-field">
            <label className="lm-label" htmlFor="lm-reason">{text.reason}</label>
            <textarea
              id="lm-reason" className="lm-control" rows={3} value={reason}
              aria-invalid={reasonMissing} aria-describedby={reasonMissing ? 'lm-reason-error' : undefined}
              onChange={event => setReason(event.target.value)}
            />
            {reasonMissing && <p id="lm-reason-error" className="lm-error" role="alert">{text.reasonRequired}</p>}
          </div>
          <div className="lm-actions">
            <button type="button" className="lm-submit" disabled={busy} onClick={() => void decide(approveListing(token, id), text.approved)}>{text.approve}</button>
            <button type="button" className="lm-submit lm-secondary" disabled={busy} onClick={rejectWithReason}>{text.reject}</button>
          </div>
        </>
      )}
    </section>
  );
}

export default function Admin() {
  const showZeroResults = /^\/admin\/zero-results\/?$/.test(location.pathname);
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [code, setCode] = useState('');
  const [items, setItems] = useState<AdminQueueItem[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloads, setReloads] = useState(0);

  const signOut = useCallback((kind: Refusal) => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setItems(null);
    setSelected(null);
    setNotice(null);
    setProblem(kind === 'forbidden' ? text.forbidden : text.unauthorized);
  }, []);

  useEffect(() => {
    if (!token || showZeroResults) return;
    let cancelled = false;
    void getQueue(token).then(result => {
      if (cancelled) return;
      if (result.kind === 'ok') {
        setProblem(null);
        setItems(result.value);
      } else if (isRefusal(result.kind)) signOut(result.kind);
      else setProblem(text.loadFailed);
    });
    return () => { cancelled = true; };
  }, [token, reloads, signOut, showZeroResults]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const entered = code.trim();
    setCode('');
    if (!entered) return setProblem(text.unauthorized);
    sessionStorage.setItem(TOKEN_KEY, entered);
    setProblem(null);
    setToken(entered);
  }

  function select(id: string) {
    setNotice(null);
    setSelected(id);
  }

  function decided(message: string) {
    setItems(rows => rows && rows.filter(row => row.id !== selected));
    setSelected(null);
    setNotice({ tone: 'status', text: message });
  }

  function conflict() {
    setSelected(null);
    setNotice({ tone: 'alert', text: text.conflict });
    setReloads(count => count + 1);
  }

  return (
    <main className="lm-page" dir="rtl">
      {!token ? (
        <form className="lm-form" onSubmit={submit} aria-labelledby="lm-sign-in-title">
          <h1 id="lm-sign-in-title" className="lm-title">{text.signIn}</h1>
          <div className="lm-field">
            <label className="lm-label" htmlFor="lm-code">{text.code}</label>
            <input
              id="lm-code" className="lm-control lm-ltr" type="password" autoComplete="off" value={code}
              aria-invalid={problem !== null} onChange={event => setCode(event.target.value)}
            />
          </div>
          {problem && <p className="lm-error" role="alert">{problem}</p>}
          <button type="submit" className="lm-submit">{text.signIn}</button>
        </form>
      ) : showZeroResults ? (
        <ZeroResults token={token} onRefused={signOut} />
      ) : (
        <>
          <h1 className="lm-title">{text.title}</h1>
          <div className="lm-status" role="status">{notice?.tone === 'status' ? notice.text : ''}</div>
          {notice?.tone === 'alert' && <p className="lm-error" role="alert">{notice.text}</p>}
          {problem && <p className="lm-error" role="alert">{problem}</p>}
          {selected && (
            <Detail key={selected} token={token} id={selected} onRefused={signOut} onDecided={decided} onConflict={conflict} />
          )}
          {!items && !problem && <p>{text.loading}</p>}
          {items && items.length === 0 && <p>{text.empty}</p>}
          {items && items.length > 0 && (
            <ul className="lm-queue">
              {items.map(row => (
                <li key={row.id}>
                  <button type="button" className="lm-queue-row" aria-current={row.id === selected} onClick={() => select(row.id)}>
                    <span className="lm-queue-name">{row.name}</span>{' '}
                    <span>{categoryLabels[row.category]}</span>{' '}
                    <span>{row.cityName}</span>{' '}
                    <bdi dir="ltr">{timeFormat.format(new Date(row.createdAt))}</bdi>
                    {row.hasImage && <>{' '}<span className="lm-queue-note">{text.hasImage}</span></>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
