export const FIELD_KEYS = {
  b2bDate: 'B2B上线日期',
  sapCode: 'SAP款号',
  series: '系列',
  season: '产品季',
  retailPrice: '零售价',
  gender: '性别',
  productName: '产品名称',
  technology: '科技',
  colorDescription: '颜色描述',
  category: '产品大类',
  ecCategory: 'EC中类',
  subCategory: '产品小类',
  warehouseCa02: 'CA02',
  warehouseCa17: 'CA17',
  sapCodeAlias: 'SAP款号.1',
  unnamed15: 'Unnamed: 15',
} as const;

export type SearchField = typeof FIELD_KEYS.sapCode | typeof FIELD_KEYS.productName;

export interface InventoryItem {
  'B2B上线日期': string | null;
  'SAP款号': string;
  '系列': string;
  '产品季': string;
  '零售价': number | null;
  '性别': string;
  '产品名称': string | null;
  '科技': string | null;
  '颜色描述': string | null;
  '产品大类': string;
  'EC中类': string;
  '产品小类': string;
  'CA02': number | null;
  'CA17': number | null;
  'SAP款号.1': string;
  'Unnamed: 15': string | null;
  id: string;
}

export const PLATFORMS = ['SHOPEE', 'LAZADA', 'TIKTOK', 'SHEIN', 'MERCADO'] as const;
export type Platform = typeof PLATFORMS[number];

export const PLATFORM_SHORTS: Record<Platform, string> = {
  SHOPEE: 'SP',
  LAZADA: 'LZ',
  TIKTOK: 'TK',
  SHEIN: 'SE',
  MERCADO: 'MD',
};

export interface ListingStatus {
  platform: Platform;
  listed: boolean;
  listedAt?: string;
  notes?: string;
}

export interface FilterState {
  dateRange: { start: string | null; end: string | null };
  category: string[];
  series: string[];
  season: string[];
  gender: string[];
  priceRange: { min: number | null; max: number | null };
  warehouse: 'CA02' | 'CA17';
  listingPlatform: Platform | null;
  listingFilter: 'listed' | 'unlisted' | null;
  searchText: string;
  searchField: SearchField;
  searchMode: 'fuzzy' | 'exact';
}

export interface ScrollState {
  isScrolling: boolean;
  speed: number;
  currentPage: number;
}

export interface FilterOptions {
  categories: string[];
  series: string[];
  seasons: string[];
  genders: string[];
  priceRange: { min: number; max: number };
}

export interface Stats {
  total: number;
  today: number;
  thisWeek: number;
  byPlatform: Record<Platform, number>;
  todayByPlatform: Record<Platform, number>;
  thisWeekByPlatform: Record<Platform, number>;
  fullyListed: number;
}
