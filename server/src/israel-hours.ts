import { GeoLocation, Zmanim } from '@hebcal/core';
import type { ListingHours, OpenStatus } from '../../shared/discovery.js';
import type { DirectoryCity, DirectoryListing } from './directory.data.js';

interface CivilDay {
  year: number;
  month: number;
  day: number;
}

export type Sunset = (city: Pick<DirectoryCity, 'latitude' | 'longitude'>, day: CivilDay) => Date;

const timeZone = 'Asia/Jerusalem';
const civilDate = new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
});
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const israelSunset: Sunset = ({ latitude, longitude }, { year, month, day }) => {
  const location = new GeoLocation(null, latitude, longitude, 0, timeZone);
  // Zmanim reads the host-local fields of its Date as the requested civil date.
  return new Zmanim(location, new Date(year, month - 1, day, 12), false).sunset();
};

function fridaySunset(city: DirectoryCity, day: CivilDay, sunset: Sunset): number | undefined {
  try {
    const time = sunset(city, day).getTime();
    return Number.isFinite(time) && civilDate.format(time) === civilDate.format(Date.UTC(
      day.year, day.month - 1, day.day, 12,
    )) ? time : undefined;
  } catch {
    return undefined;
  }
}

export function hoursForSearch(now: Date, city: DirectoryCity, sunset: Sunset) {
  const parts = Object.fromEntries(civilDate.formatToParts(now).map(({ type, value }) => [type, Number(value)]));
  const { year, month, day } = parts;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;
  const friday = weekday === 5;
  const sunsetTime = friday ? fridaySunset(city, { year, month, day }, sunset) : undefined;
  const currentTime = localTime.format(now);

  return (listing: DirectoryListing): { status: OpenStatus; hours: ListingHours } => {
    const interval = listing.hours[weekday];
    const fridayClosingAvailable = friday ? sunsetTime !== undefined : null;
    if (!interval) {
      return { status: 'closed', hours: { opens: null, closes: null, fridayClosingAvailable } };
    }

    const { opens, closes } = interval;
    if (fridayClosingAvailable === false) {
      return { status: 'unavailable', hours: { opens, closes, fridayClosingAvailable } };
    }

    const cutoff = sunsetTime === undefined ? Infinity :
      sunsetTime - (listing.fridayOffsetMinutes ?? 60) * 60_000;
    const closingTime = Number.isFinite(cutoff) ? localTime.format(cutoff) : closes;
    const open = currentTime >= opens && currentTime < closes && now.getTime() < cutoff;
    return {
      status: open ? 'open' : 'closed',
      hours: { opens, closes: closingTime < closes ? closingTime : closes, fridayClosingAvailable },
    };
  };
}
