import { useEffect, useState } from 'react';
import type { ResubmitListing } from '../../../shared/moderation';
import { getCities } from '../discovery-api';
import { ListingForm, sentMessage } from '../register/ListingForm';
import type { SubmitOutcome } from '../register/register-api';
import { getRejected, getRejectedImage, resubmitListing } from '../register/resubmit-api';
import '../moderation.css';

const text = {
  title: 'תיקון ושליחה מחדש',
  reason: 'סיבת הדחייה',
  badLink: 'הקישור אינו תקף או שכבר נעשה בו שימוש',
  failed: 'לא הצלחנו לטעון את הרישום. נסו שוב',
  retry: 'ניסיון חוזר',
  image: 'התמונה הנוכחית',
  keepImage: 'התמונה הזו תישאר אם לא תבחרו תמונה חדשה.',
  imageFailed: 'לא הצלחנו להציג את התמונה הנוכחית. היא תישאר אם לא תבחרו תמונה חדשה.',
};

type State =
  | { state: 'loading' } | { state: 'badLink' } | { state: 'error' } | { state: 'sent' }
  | { state: 'ready'; listing: ResubmitListing; cities: { id: string; name: string }[] };

const tokenInAddress = () => location.hash.slice(1);

function CurrentImage({ token }: { token: string }) {
  const [source, setSource] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    getRejectedImage(token, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setSource(url);
    }, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [token]);

  if (failed) return <p className="lm-error" role="alert">{text.imageFailed}</p>;
  return (
    <figure className="lm-current-image">
      {source && <img src={source} alt={text.image} />}
      <figcaption>{text.keepImage}</figcaption>
    </figure>
  );
}

function Resubmission({ token }: { token: string }) {
  const [view, setView] = useState<State>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return setView({ state: 'badLink' });
    const controller = new AbortController();
    setView({ state: 'loading' });
    // The form waits for the cities too, so it starts with the right one selected.
    Promise.all([getRejected(token, controller.signal), getCities(controller.signal).catch(() => null)])
      .then(([outcome, cities]) => {
        if (controller.signal.aborted) return;
        if (outcome.kind === 'badLink') setView({ state: 'badLink' });
        else if (outcome.kind === 'failed' || !cities) setView({ state: 'error' });
        else setView({ state: 'ready', listing: outcome.listing, cities });
      });
    return () => controller.abort();
  }, [token, attempt]);

  async function send(body: FormData): Promise<SubmitOutcome> {
    const outcome = await resubmitListing(token, body);
    if (outcome.kind !== 'badLink') return outcome;
    setView({ state: 'badLink' });
    return { kind: 'failed' };
  }

  return (
    <main className="lm-page" dir="rtl">
      <h1 className="lm-title" id="lm-resubmit-title">{text.title}</h1>
      {view.state === 'ready' && <>
        <section className="lm-reason" aria-labelledby="lm-reason-title">
          <h2 id="lm-reason-title">{text.reason}</h2>
          <p>{view.listing.rejectionReason}</p>
        </section>
        <ListingForm
          labelledBy="lm-resubmit-title" cities={view.cities} initial={view.listing} send={send}
          onSent={() => setView({ state: 'sent' })}
        >
          {view.listing.hasImage && <CurrentImage token={token} />}
        </ListingForm>
      </>}
      {view.state === 'badLink' && <p className="lm-error" role="alert">{text.badLink}</p>}
      {view.state === 'error' && <>
        <p className="lm-error" role="alert">{text.failed}</p>
        <button className="lm-submit" type="button" onClick={() => setAttempt(count => count + 1)}>{text.retry}</button>
      </>}
      <div className="lm-status" role="status">{view.state === 'sent' && sentMessage}</div>
    </main>
  );
}

export default function Resubmit() {
  const [token, setToken] = useState(tokenInAddress);

  // Opening another link in the same tab changes only the part after the #, which loads no new page.
  useEffect(() => {
    const change = () => setToken(tokenInAddress());
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);

  return <Resubmission key={token} token={token} />;
}
