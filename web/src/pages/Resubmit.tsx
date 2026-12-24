import { useEffect, useState, useSyncExternalStore } from 'react';
import type { City } from '../../../shared/discovery';
import type { RejectedListing } from '../../../shared/moderation';
import { getCities } from '../discovery-api';
import { ListingForm, success } from '../register/ListingForm';
import { submitListing } from '../register/register-api';
import { getRejectedImage, getRejectedListing } from '../register/resubmit-api';
import '../moderation.css';
import '../register/resubmit.css';

const text = {
  title: 'תיקון ושליחה מחדש',
  reason: 'סיבת הדחייה',
  loading: 'טוענים…',
  loadFailed: 'לא הצלחנו לטעון את הנתונים. נסו שוב',
  retry: 'ניסיון חוזר',
  invalidLink: 'הקישור אינו תקף. אולי כבר שלחתם תיקון, או שיש הודעה חדשה יותר עם קישור אחר.',
  image: 'תמונת העסק',
  imageHint: 'אם לא תבחרו תמונה חדשה, התמונה הנוכחית תישאר.',
  removeImage: 'הסרת התמונה הנוכחית',
};

const codePattern = /^[0-9a-f]{64}$/;

type View =
  | { state: 'loading' | 'failed' | 'invalidLink' | 'sent' }
  | { state: 'ready'; listing: RejectedListing; cities: City[] };

function StoredImage({ code }: { code: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let created: string | null = null;
    void getRejectedImage(code, controller.signal).then(found => {
      if (controller.signal.aborted || found.kind !== 'ok') return;
      created = URL.createObjectURL(found.value);
      setUrl(created);
    });
    return () => {
      controller.abort();
      if (created) URL.revokeObjectURL(created);
    };
  }, [code]);

  return (
    <div className="lm-stored-image">
      {url && <img className="lm-image" src={url} alt={text.image} />}
      <p className="lm-meta">{text.imageHint}</p>
      <label className="lm-check"><input type="checkbox" name="removeImage" value="true" />{text.removeImage}</label>
    </div>
  );
}

function Correction({ code }: { code: string }) {
  const [view, setView] = useState<View>({ state: codePattern.test(code) ? 'loading' : 'invalidLink' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!codePattern.test(code)) return;
    const controller = new AbortController();
    setView({ state: 'loading' });
    // The form waits for the cities: a city that isn't in the list yet can't be filled in.
    void Promise.all([getRejectedListing(code, controller.signal), getCities(controller.signal).catch(() => null)])
      .then(([found, cities]) => {
        if (controller.signal.aborted) return;
        if (found.kind === 'invalidLink') setView({ state: 'invalidLink' });
        else if (found.kind === 'failed' || !cities) setView({ state: 'failed' });
        else setView({ state: 'ready', listing: found.value, cities });
      });
    return () => controller.abort();
  }, [code, attempt]);

  useEffect(() => {
    if (view.state !== 'sent') return;
    // The used link, opened again in this tab, changes nothing in the address and loads no page. It only gives this event.
    const again = () => setAttempt(count => count + 1);
    window.addEventListener('popstate', again);
    return () => window.removeEventListener('popstate', again);
  }, [view.state]);

  return (
    <>
      {view.state === 'loading' && <p>{text.loading}</p>}
      {view.state === 'invalidLink' && <p className="lm-error" role="alert">{text.invalidLink}</p>}
      {view.state === 'failed' && <>
        <p className="lm-error" role="alert">{text.loadFailed}</p>
        <button className="lm-submit" type="button" onClick={() => setAttempt(count => count + 1)}>{text.retry}</button>
      </>}
      {view.state === 'ready' && <>
        <section className="lm-reason" aria-labelledby="lm-reason-title">
          <h2 id="lm-reason-title">{text.reason}</h2>
          <p>{view.listing.rejectionReason}</p>
        </section>
        <ListingForm
          titleId="lm-resubmit-title" cities={view.cities} values={view.listing}
          beforeImage={view.listing.hasImage && <StoredImage code={code} />}
          send={data => submitListing(data, code)}
          onSent={() => setView({ state: 'sent' })} onInvalidLink={() => setView({ state: 'invalidLink' })}
        />
      </>}
      <div className="lm-status" role="status">{view.state === 'sent' && success}</div>
    </>
  );
}

function onHashChange(changed: () => void) {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
}

export default function Resubmit() {
  // A second link that is opened in the same tab changes only this part, without loading the page again.
  const code = useSyncExternalStore(onHashChange, () => location.hash.slice(1));
  return (
    <main className="lm-page" dir="rtl">
      <h1 className="lm-title" id="lm-resubmit-title">{text.title}</h1>
      <Correction key={code} code={code} />
    </main>
  );
}
