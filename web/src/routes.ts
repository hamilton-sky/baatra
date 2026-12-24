export type Route = { page: 'Register' | 'Resubmit' | 'Listing' | 'Admin' | 'ZeroResults'; id?: string };

export function routeFor(pathname: string): Route | null {
  if (/^\/register\/?$/.test(pathname)) return { page: 'Register' };
  if (/^\/resubmit\/?$/.test(pathname)) return { page: 'Resubmit' };
  const listing = /^\/listing\/([^/]+)\/?$/.exec(pathname);
  if (listing) return { page: 'Listing', id: decodeURIComponent(listing[1]) };
  if (/^\/admin\/zero-results\/?$/.test(pathname)) return { page: 'ZeroResults' };
  if (/^\/admin(?:\/.*)?$/.test(pathname)) return { page: 'Admin' };
  return null;
}
