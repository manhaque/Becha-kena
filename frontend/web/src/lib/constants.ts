export const MAX_ACTIVE_LISTINGS = 5;
export const MAX_PHOTOS = 6;
export const MIN_PHOTOS = 2;
export const MAX_PHOTO_MB = 5;
export const MAX_SELFIE_MB = 8;

export const CATEGORIES = [
  { value: 'SMARTPHONES', label: 'Smartphones', slug: 'smartphones' },
  { value: 'LAPTOPS', label: 'Laptops', slug: 'laptops' },
  { value: 'ELECTRONICS', label: 'Electronics', slug: 'electronics' },
] as const;

export type CategoryValue = (typeof CATEGORIES)[number]['value'];

export const CONDITIONS = [
  { value: 'BRAND_NEW', label: 'Brand New' },
  { value: 'LIKE_NEW', label: 'Like New' },
  { value: 'GOOD', label: 'Good' },
  { value: 'FAIR', label: 'Fair' },
] as const;

export type ConditionValue = (typeof CONDITIONS)[number]['value'];

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
] as const;

export type SortValue = (typeof SORT_OPTIONS)[number]['value'];

