import { useEffect, useState } from 'react';
import type { OpenStatus } from '../../../shared/discovery';
import type { ListingDetail } from '../../../shared/moderation';
import { categoryLabels } from '../categories';
import { getListing } from '../listing/listing-api';
import '../moderation.css';
import '../listing/listing.css';

const text = {
  notFound: 'העסק לא נמצא',
  failed: 'לא הצלחנו לטעון את העסק. נסו שוב',
  retry: 'ניסיון חוזר',
  closedToday: 'סגור היום',
  fridayUnavailable: 'שעת סגירת שישי לא זמינה',
};

const statusLabels: Record<OpenStatus, string> = { open: 'פתוח', closed: 'סגור', unavailable: 'לא זמין' };

// Schedule days are ISO weekdays: 7 is Sunday.
const dayNames: Record<number, string> = {
  7: 'יום ראשון', 1: 'יום שני', 2: 'יום שלישי', 3: 'יום רביעי', 4: 'יום חמישי', 5: 'יום שישי', 6: 'שבת',
};

type State = { state: 'loading' } | { state: 'notFound' } | { state: 'error' } | { state: 'ready'; listing: ListingDetail };

function Detail({ listing }: { listing: ListingDetail }) {
  const { opens, closes, fridayClosingAvailable } = listing.hours;
  return (
    <article className="lm-detail">
      <h1 className="lm-title"><bdi>{listing.name}</bdi></h1>
      <p className="lm-meta">{categoryLabels[listing.category]}</p>
      <p className="lm-meta"><bdi>{listing.neighborhood}</bdi> · <bdi>{listing.cityName}</bdi></p>
      <p className="lm-meta">{statusLabels[listing.status]}</p>
      <p className="lm-hours">
        {opens && closes ? <>
          <bdi dir="ltr">{opens}–{closes}</bdi>
          {fridayClosingAvailable === false && <small>{text.fridayUnavailable}</small>}
        </> : text.closedToday}
      </p>
      <a className="lm-call" href={`tel:${listing.phone}`}>חיוג</a>
      {listing.imageUrl && <img className="lm-image" src={listing.imageUrl} alt="תמונת העסק" />}
      <table className="lm-schedule">
        <caption>שעות פעילות</caption>
        <tbody>
          {listing.schedule.map(entry => (
            <tr key={entry.day}>
              <th scope="row">{dayNames[entry.day]}</th>
              <td className="lm-ltr">{entry.opens}–{entry.closes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lm-meta">סגירה בערב שבת {listing.fridayOffsetMinutes} דקות לפני השקיעה</p>
    </article>
  );
}

export default function Listing({ id }: { id?: string }) {
  const [view, setView] = useState<State>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setView({ state: 'loading' });
    getListing(id ?? '', controller.signal).then(outcome => {
      if (controller.signal.aborted) return;
      setView(outcome.kind === 'ok' ? { state: 'ready', listing: outcome.listing }
        : outcome.kind === 'notFound' ? { state: 'notFound' } : { state: 'error' });
    });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <main className="lm-page" dir="rtl">
      {view.state === 'ready' && <Detail listing={view.listing} />}
      {view.state === 'notFound' && <h1 className="lm-title">{text.notFound}</h1>}
      {view.state === 'error' && <>
        <p className="lm-error" role="alert">{text.failed}</p>
        <button className="lm-submit" type="button" onClick={() => setAttempt(count => count + 1)}>{text.retry}</button>
      </>}
    </main>
  );
}
