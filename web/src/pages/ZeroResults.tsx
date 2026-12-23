import { useEffect, useState } from 'react';
import type { ZeroResultItem } from '../../../shared/moderation';
import { getZeroResults } from '../admin/admin-api';
import { isRefusal, SignIn, useAccessCode, type Refusal } from '../admin/SignIn';
import { categoryLabels } from '../categories';
import '../moderation.css';
import '../admin/admin.css';

const text = {
  title: 'חיפושים ללא תוצאות',
  category: 'קטגוריה',
  city: 'עיר',
  count: 'מספר חיפושים',
  allCities: 'כל הערים',
  noCategory: 'ללא קטגוריה',
  empty: 'אין עדיין חיפושים ללא תוצאות',
  loading: 'טוענים…',
  loadFailed: 'לא הצלחנו לטעון את הנתונים. נסו שוב',
};

function Counts({ items }: { items: ZeroResultItem[] }) {
  const [city, setCity] = useState('');
  const cities = [...new Map(items.map(item => [item.city, item.cityName]))].sort(([, a], [, b]) => a.localeCompare(b, 'he'));

  return (
    <>
      <div className="lm-field lm-filter">
        <label className="lm-label" htmlFor="lm-city">{text.city}</label>
        <select id="lm-city" className="lm-control" value={city} onChange={event => setCity(event.target.value)}>
          <option value="">{text.allCities}</option>
          {cities.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <table className="lm-table" aria-labelledby="lm-zero-results-title">
        <thead>
          <tr><th scope="col">{text.category}</th><th scope="col">{text.city}</th><th scope="col">{text.count}</th></tr>
        </thead>
        <tbody>
          {items.filter(item => !city || item.city === city).map(item => (
            <tr key={`${item.city} ${item.category}`}>
              <td>{item.category ? categoryLabels[item.category] : text.noCategory}</td>
              <td><bdi>{item.cityName}</bdi></td>
              <td>{item.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function ZeroResultsList({ token, onRefused }: { token: string; onRefused: (kind: Refusal) => void }) {
  const [items, setItems] = useState<ZeroResultItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getZeroResults(token).then(result => {
      if (cancelled) return;
      if (result.kind === 'ok') setItems(result.value);
      else if (isRefusal(result.kind)) onRefused(result.kind);
      else setFailed(true);
    });
    return () => { cancelled = true; };
  }, [token, onRefused]);

  return (
    <>
      <h1 id="lm-zero-results-title" className="lm-title">{text.title}</h1>
      {failed && <p className="lm-error" role="alert">{text.loadFailed}</p>}
      {!items && !failed && <p>{text.loading}</p>}
      {items && items.length === 0 && <p>{text.empty}</p>}
      {items && items.length > 0 && <Counts items={items} />}
    </>
  );
}

export default function ZeroResults() {
  const { token, refusal, signIn, refuse } = useAccessCode();
  return (
    <main className="lm-page" dir="rtl">
      {token ? <ZeroResultsList token={token} onRefused={refuse} /> : <SignIn refusal={refusal} onSubmit={signIn} />}
    </main>
  );
}
