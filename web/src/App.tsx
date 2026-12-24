import { useEffect, useRef, useState } from 'react';
import { categories, type Category, type City, type SearchResult } from '../../shared/discovery';
import { CategoryIcon, categoryLabels } from './categories';
import { Results } from './Results';
import { getCities, searchDirectory } from './discovery-api';

const cityStorageKey = 'baatra.city';
const typingPauseMs = 500;

function restoreCity(cities: City[]) {
  try {
    const saved = sessionStorage.getItem(cityStorageKey);
    if (cities.some(city => city.id === saved)) return saved ?? '';
    sessionStorage.removeItem(cityStorageKey);
  } catch {
    // City selection still works when storage is restricted.
    return '';
  }
  return '';
}

function rememberCity(city: string) {
  try {
    if (city) sessionStorage.setItem(cityStorageKey, city);
    else sessionStorage.removeItem(cityStorageKey);
  } catch {
    // Storage is optional.
    return;
  }
}

function limitKeyword(value: string) {
  const sanitized = value.replace(/\p{Cc}/gu, '');
  const codePoints = [...sanitized.trim()];
  return codePoints.length > 100 ? codePoints.slice(0, 100).join('') : sanitized;
}

function CityScene() {
  return (
    <svg className="city-scene" viewBox="0 0 512 340" aria-hidden="true" fill="none">
      <defs>
        <pattern id="awning" width="36" height="48" patternUnits="userSpaceOnUse">
          <path d="M0 0h36v48H0z" fill="#fff4de" /><path d="M0 0h18v48H0z" fill="#e58c76" />
        </pattern>
        <pattern id="stone" width="40" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 0h40M0 12h40M10 0v12m20 0v12" stroke="#b67a63" strokeOpacity=".19" />
        </pattern>
      </defs>
      <circle cx="258" cy="170" r="143" fill="#f8eed2" />
      <circle cx="158" cy="89" r="27" fill="#edbd74" />
      <g fill="#f9f5e8"><path d="M322 63h72a13 13 0 0 0-22-9 18 18 0 0 0-33 3 12 12 0 0 0-17 6Z" /><path d="M88 112h43a8 8 0 0 0-11-7 11 11 0 0 0-19 2 8 8 0 0 0-13 5Z" /></g>
      <g stroke="#29463d" strokeWidth="2" strokeLinejoin="round">
        <path d="M45 273v-92h69v92" fill="#c3d2b3" />
        <path d="M52 181v-19h55v19m-41 16v17m23-17v17" />
        <path d="M340 283V133h91v150" fill="#dfab8b" />
        <path d="M338 133h95l-47-39z" fill="#bb6858" />
        <path d="M364 160h17v29h-17zm28 0h17v29h-17z" fill="#fff4de" />
        <path d="M340 205h91" />
        <path d="M120 285V149h223v136z" fill="#f1d4ac" />
        <path d="M120 285V149h223v136z" fill="url(#stone)" />
        <path d="M115 148h233v-13H115z" fill="#b9c5a0" />
        <path d="M145 277v-65h63v65z" fill="#4c7c70" />
        <path d="M157 239h39m-19-22v56m-23-3h45" stroke="#bdd5bd" />
        <path d="M248 285v-52a25 25 0 0 1 50 0v52z" fill="#285147" />
        <path d="M256 283v-49a17 17 0 0 1 34 0v49m-24-20h5" stroke="#ebd5ac" />
        <path d="m115 199 15-33h199l18 33a9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 9 9 0 0 1-18 0 8 8 0 0 1-16 0Z" fill="url(#awning)" />
        <path d="M111 197h235" strokeOpacity=".55" />
        <path d="M38 286h425M62 305h347m-327 14h109m123-1h56" strokeOpacity=".35" strokeLinecap="round" />
        <path d="M408 246c-25 0-33-28-16-40-3-21 34-32 45-7 19 4 18 33 4 40-8 8-19 9-33 7Z" fill="#8eab85" />
        <path d="M418 284v-69m0 21 14-11m-14 16-12-9" />
        <path d="M90 266c-14-4-14-19-10-22 10-4 15 7 13 17 2-11 10-15 15-12 6 9-4 16-15 18m-10 3h23l-5 15H88z" fill="#bd725a" />
        <path d="M354 284h29l-5-13h-20z" fill="#d68166" />
      </g>
    </svg>
  );
}

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T };
type SearchLoad = Load<SearchResult[]> & { key: string };

export function App() {
  const [cities, setCities] = useState<Load<City[]>>({ state: 'loading' });
  const [city, setCity] = useState('');
  const [category, setCategory] = useState<Category>();
  const [keyword, setKeyword] = useState('');
  const [economic, setEconomic] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [cityAttempt, retryCities] = useState(0);
  const [searchAttempt, retrySearch] = useState(0);
  const [search, setSearch] = useState<SearchLoad>();
  const q = keyword.trim();
  const key = JSON.stringify([city, category, q, openNow, searchAttempt]);
  const choices = JSON.stringify([city, category, openNow, searchAttempt]);
  const lastChoices = useRef('');

  useEffect(() => {
    const request = new AbortController();
    getCities(request.signal).then(data => {
      if (request.signal.aborted) return;
      setCity(restoreCity(data));
      setCities({ state: 'ready', data });
    }, () => {
      if (!request.signal.aborted) setCities({ state: 'error' });
    });
    return () => request.abort();
  }, [cityAttempt]);

  useEffect(() => {
    // The server stores every search that finds nothing, so a word is searched when the typing pauses, not at each letter.
    const onlyTyped = choices === lastChoices.current;
    lastChoices.current = choices;
    if (!city) return;
    const request = new AbortController();
    // Clear any previous result for this key when a user revisits a filter combination.
    setSearch({ state: 'loading', key });
    const send = () => {
      searchDirectory({ city, category, q, openNow }, request.signal).then(data => {
        if (!request.signal.aborted) setSearch({ state: 'ready', key, data });
      }, () => {
        if (!request.signal.aborted) setSearch({ state: 'error', key });
      });
    };
    let pause: ReturnType<typeof setTimeout> | undefined;
    if (onlyTyped) pause = setTimeout(send, typingPauseMs);
    else send();
    return () => {
      clearTimeout(pause);
      request.abort();
    };
  }, [city, category, q, openNow, key, choices]);

  const current = city && search?.key === key ? search : undefined;
  const listings = current?.state === 'ready' ? current.data : undefined;
  let status = 'בחרו עיר כדי להתחיל בחיפוש';
  if (cities.state === 'loading') status = 'טוענים את רשימת הערים…';
  else if (cities.state === 'error') status = 'לא הצלחנו לטעון את רשימת הערים';
  else if (cities.data.length === 0) status = 'אין ערים זמינות כרגע';
  else if (city && (!current || current.state === 'loading')) status = 'מחפשים עסקים…';
  else if (current?.state === 'error') status = 'לא הצלחנו לטעון את התוצאות';
  else if (listings?.length === 1) status = 'נמצא עסק אחד';
  else if (listings) status = listings.length ? `${listings.length} עסקים נמצאו` : 'לא נמצאו עסקים מתאימים';

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <div className="wordmark">
            <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="9" fill="currentColor" />
              <path d="M9 16h18l-3-5H12Zm2 2v8h14v-8m-10 8v-6h6v6" fill="none" stroke="#fff9ed" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9 16c0 4 5 4 5 0 0 4 4 4 4 0 0 4 4 4 4 0 0 4 5 4 5 0" fill="none" stroke="#fff9ed" strokeWidth="1.6" />
            </svg>
            <span>באתרא</span>
          </div>
          <span className="header-caption">מדריך העסקים המקומי</span>
        </div>
      </header>
      <main className="container directory">
        <section className={city ? "hero hero--selected" : "hero"} aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">העסקים הטובים<br /> <em>קרובים לבית.</em></h1>
            <p className="hero-intro">מצאו חנויות, בעלי מקצוע ושירותים בעיר שלכם.</p>
            <label className="city-field">
              <span>העיר שלי</span>
              <span className="select-wrap">
                <svg className="pin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" />
                </svg>
                <select value={city} disabled={cities.state !== 'ready' || cities.data.length === 0} onChange={event => {
                  setCity(event.target.value);
                  rememberCity(event.target.value);
                }}>
                  <option value="">בחירת עיר</option>
                  {cities.state === 'ready' && cities.data.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <svg className="chevron" width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
              </span>
            </label>
          </div>
          <CityScene />
        </section>
        <section className="filters" aria-label="סינון עסקים">
          <h2>מה מחפשים?</h2>
          <div className="categories" aria-label="קטגוריות" role="group">
            {categories.map(item => (
              <button key={item} type="button" className={`category category--${item}`} aria-pressed={category === item} onClick={() => setCategory(category === item ? undefined : item)}>
                <span className="category-icon"><CategoryIcon category={item} /></span>
                <span>{categoryLabels[item]}</span>
              </button>
            ))}
          </div>
          <div className="filter-row">
            <label className="keyword-field">
              <span className="sr-only">חיפוש</span>
              <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg>
              <input type="text" dir="auto" placeholder="שם עסק או שכונה" value={keyword} onChange={event => setKeyword(limitKeyword(event.target.value))} />
            </label>
            <label className="open-filter">
              <input type="checkbox" checked={openNow} onChange={event => setOpenNow(event.target.checked)} />
              <span>פתוח עכשיו</span>
            </label>
          </div>
        </section>
        <div className="results-toolbar">
          <div className="discovery-status" role="status"><span>{status}</span></div>
          {city && <button type="button" className="view-toggle" aria-pressed={economic} onClick={() => setEconomic(!economic)}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M3 4h14v12H3zM3 8h14M3 12h14M8 4v12" />
            </svg>
            תצוגה חסכונית
          </button>}
        </div>
        {cities.state === 'error' && <button className="retry" onClick={() => {
          setCities({ state: 'loading' });
          retryCities(count => count + 1);
        }}>ניסיון חוזר</button>}
        {current?.state === 'error' && <button className="retry" onClick={() => retrySearch(count => count + 1)}>ניסיון חוזר</button>}
        {listings && listings.length > 0 && <Results listings={listings} economic={economic} />}
      </main>
    </>
  );
}
