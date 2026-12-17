import type { Category } from '../../shared/discovery';

export const categoryLabels: Record<Category, string> = {
  food: 'אוכל',
  fashion: 'אופנה',
  professionals: 'מקצוע',
  'home-services': 'בית',
  education: 'חינוך',
};

const paths: Record<Category, string> = {
  food: 'M3 17h18M5 15a7 7 0 0 1 14 0M12 6V4M4 20h16',
  fashion: 'm8 5-5 3 3 5 2-1v8h8v-8l2 1 3-5-5-3a4 4 0 0 1-8 0Z',
  professionals: 'M3 8h18v12H3zM8 8V4h8v4M3 12a19 19 0 0 0 18 0M12 13v3',
  'home-services': 'm3 11 9-7 9 7M5 10v10h14V10m-9 10v-6h4v6',
  education: 'M12 7a9 9 0 0 0-9-2v14a9 9 0 0 1 9 2 9 9 0 0 1 9-2V5a9 9 0 0 0-9 2v14',
};

export function CategoryIcon({ category }: { category: Category }) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[category]} />
  </svg>;
}
