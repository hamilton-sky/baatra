import { useLayoutEffect, useRef } from 'react';
import type { OpenStatus, SearchResult } from '../../shared/discovery';
import { CategoryIcon, categoryLabels } from './categories';

const statusLabels: Record<OpenStatus, string> = {
  open: 'פתוח',
  closed: 'סגור',
  unavailable: 'לא זמין',
};

function ListingStatus({ status }: { status: OpenStatus }) {
  return <span className={`listing-status listing-status--${status}`}>{statusLabels[status]}</span>;
}

function CallLink({ listing }: { listing: SearchResult }) {
  return <a className="listing-call" href={`tel:${listing.phone}`} aria-label={`חיוג אל \u2068${listing.name}\u2069`}>
    חיוג
  </a>;
}

function ListingCard({ listing }: { listing: SearchResult }) {
  const { opens, closes, fridayClosingAvailable } = listing.hours;
  return <article className="listing-card">
    <img
      className={`storefront storefront--${listing.illustration}`}
      src={`/storefronts/${listing.illustration}.svg`}
      alt=""
    />
    <div className="listing-content">
      <div className="listing-meta">
        <span className={`listing-category category--${listing.category}`}>
          <CategoryIcon category={listing.category} />{categoryLabels[listing.category]}
        </span>
        <ListingStatus status={listing.status} />
      </div>
      <h3><bdi>{listing.name}</bdi></h3>
      <p className="listing-location"><bdi>{listing.neighborhood}</bdi> · <bdi>{listing.cityName}</bdi></p>
      <div className="listing-footer">
        <div className="listing-hours">
          {opens && closes ? <>
            <bdi dir="ltr">{opens}–{closes}</bdi>
            {fridayClosingAvailable === false && <small>שעת סגירת שישי לא זמינה</small>}
          </> : 'סגור היום'}
        </div>
        <CallLink listing={listing} />
      </div>
    </div>
  </article>;
}

function VisualResults({ listings }: { listings: SearchResult[] }) {
  const grid = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const cards = grid.current?.children;
    if (!cards) return;

    // The grid uses 4px rows. Round up the card plus its 16px gutter.
    const measure = (card: HTMLElement) => {
      card.style.gridRowEnd = `span ${Math.ceil((card.getBoundingClientRect().height + 16) / 4)}`;
    };
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) measure(target as HTMLElement);
    });
    for (const card of cards) {
      measure(card as HTMLElement);
      observer.observe(card);
    }
    return () => observer.disconnect();
  }, [listings]);

  return <div className="listing-grid" ref={grid}>
    {listings.map(listing => <ListingCard key={listing.id} listing={listing} />)}
  </div>;
}

export function Results({ listings, economic }: { listings: SearchResult[]; economic: boolean }) {
  if (!economic) return <VisualResults listings={listings} />;

  return <table className="listing-table" aria-label="תוצאות חיפוש">
    <thead><tr>
      <th scope="col">עסק</th>
      <th scope="col">קטגוריה</th>
      <th scope="col">מצב</th>
      <th scope="col">מיקום</th>
      <th scope="col">פעולה</th>
    </tr></thead>
    <tbody>
      {listings.map(listing => <tr key={listing.id}>
        <td><bdi>{listing.name}</bdi></td>
        <td>{categoryLabels[listing.category]}</td>
        <td><ListingStatus status={listing.status} /></td>
        <td><bdi>{listing.neighborhood}</bdi></td>
        <td><CallLink listing={listing} /></td>
      </tr>)}
    </tbody>
  </table>;
}
