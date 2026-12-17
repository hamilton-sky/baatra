export const categories = ['food', 'fashion', 'professionals', 'home-services', 'education'] as const;

export type Category = (typeof categories)[number];
export type Illustration = Category;
export type OpenStatus = 'open' | 'closed' | 'unavailable';

export interface City {
  id: string;
  name: string;
}

export interface CitiesResponse {
  cities: City[];
}

export interface SearchFilters {
  city: string;
  category?: Category;
  q?: string;
  openNow?: boolean;
}

export interface ListingHours {
  opens: string | null;
  closes: string | null;
  fridayClosingAvailable: boolean | null;
}

export interface SearchResult {
  id: string;
  name: string;
  category: Category;
  neighborhood: string;
  cityName: string;
  phone: string;
  illustration: Illustration;
  status: OpenStatus;
  hours: ListingHours;
}

export interface SearchResponse {
  results: SearchResult[];
}

export interface DirectoryError {
  error: 'invalid_search' | 'directory_unavailable';
}
