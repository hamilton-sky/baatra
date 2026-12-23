import { useEffect, useState } from 'react';
import type { ZeroResultItem } from '../../../shared/moderation';
import { categoryLabels } from '../categories';
import { getZeroResults } from './admin-api';

const text = {
  title: 'חיפושים ללא תוצאות',
  city: 'עיר',
  allCities: 'כל הערים',
  category: 'קטגוריה',
  noCategory: 'ללא קטגוריה',
  count: 'חיפושים',
  empty: 'עדיין אין חיפושים ללא תוצאות',
  loading: 'טוענים…',
  loadFailed: 'לא הצלחנו לטעון את הנתונים. נסו שוב',
};

export function ZeroResults({ token, onRefused }: {
  token: string;
  onRefused: (kind: 'unauthorized' | 'forbidden') => void;
}) {
  const [items, setItems] = useState<ZeroResultItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [city, setCity] = useState('');

  useEffect(() => {
    let cancelled = false;
    void getZeroResults(token).then(result => {
      if (cancelled) return;
      if (result.kind === 'ok') setItems(result.value);
      else if (result.kind === 'unauthorized' || result.kind === 'forbidden') onRefused(result.kind);
      else setFailed(true);
    });
    return () => { cancelled = true; };
  }, [token, onRefused]);

  const cities = [...new Map(items?.map(item => [item.city, item.cityName]))];

  return (
    <>
      <h1 id="lm-zero-results-title" className="lm-title">{text.title}</h1>
      {failed && <p className="lm-error" role="alert">{text.loadFailed}</p>}
      {!items && !failed && <p>{text.loading}</p>}
      {items && items.length === 0 && <p>{text.empty}</p>}
      {items && items.length > 0 && (
        <>
          <div className="lm-field">
            <label className="lm-label" htmlFor="lm-city">{text.city}</label>
            <select id="lm-city" className="lm-control" value={city} onChange={event => setCity(event.target.value)}>
              <option value="">{text.allCities}</option>
              {cities.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
          <table className="lm-zero-results" aria-labelledby="lm-zero-results-title">
            <thead>
              <tr><th scope="col">{text.category}</th><th scope="col">{text.city}</th><th scope="col">{text.count}</th></tr>
            </thead>
            <tbody>
              {items.filter(item => !city || item.city === city).map(item => (
                <tr key={`${item.city} ${item.category ?? ''}`}>
                  <td>{item.category ? categoryLabels[item.category] : text.noCategory}</td>
                  <td>{item.cityName}</td>
                  <td>{item.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
