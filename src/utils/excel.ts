import * as XLSX from 'xlsx';
import { FIELD_KEYS, PLATFORMS } from '../types';
import type { InventoryItem, FilterOptions, ListingStatus, Platform } from '../types';

const STORAGE_KEY = 'b2b_listing_status';

function normalizeMonthDayDate(value: number | string, currentYear: number): string | null {
  const normalizedValue = value
    .toString()
    .trim()
    .replace(/[年/.]/g, '-')
    .replace(/[月]/g, '-')
    .replace(/[日]/g, '');

  const parts = normalizedValue.split('-').filter(Boolean);
  if (parts.length !== 2) return null;

  const month = Number(parts[0]);
  const day = Number(parts[1]);

  if (!Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  return `${currentYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function normalizeB2BDate(rawValue: unknown): string | null {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return null;
  }

  const currentYear = new Date().getFullYear();

  if (typeof rawValue === 'number') {
    if (rawValue > 100) {
      const excelEpoch = new Date(1899, 11, 30);
      const date = new Date(excelEpoch.getTime() + rawValue * 86400000);
      return formatDate(date);
    }

    return normalizeMonthDayDate(rawValue, currentYear);
  }

  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) return null;

    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
      const parsed = parseDate(trimmed);
      return parsed ? formatDate(parsed) : null;
    }

    return normalizeMonthDayDate(trimmed, currentYear);
  }

  if (rawValue instanceof Date) {
    return formatDate(rawValue);
  }

  return null;
}

function parseNumericCell(rawValue: unknown): number | null {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return null;
  }

  const normalized = rawValue.toString().replace(/,/g, '').trim();
  if (!normalized) return null;

  const value = Number(normalized);
  return Number.isNaN(value) ? null : value;
}

export function parseExcelFile(file: File): Promise<InventoryItem[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const lastSheetName = workbook.SheetNames[workbook.SheetNames.length - 1];
        const worksheet = workbook.Sheets[lastSheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
          raw: false,
          defval: '',
          dateNF: 'yyyy-mm-dd',
        });

        const processedData: InventoryItem[] = rows.map((row, index) => {
          const id = `${row[FIELD_KEYS.sapCode] || ''}_${index}_${row[FIELD_KEYS.colorDescription] || index}`;

          return {
            [FIELD_KEYS.b2bDate]: normalizeB2BDate(row[FIELD_KEYS.b2bDate]),
            [FIELD_KEYS.sapCode]: String(row[FIELD_KEYS.sapCode] || ''),
            [FIELD_KEYS.series]: String(row[FIELD_KEYS.series] || ''),
            [FIELD_KEYS.season]: String(row[FIELD_KEYS.season] || ''),
            [FIELD_KEYS.retailPrice]:
              parseNumericCell(row[FIELD_KEYS.retailPrice]),
            [FIELD_KEYS.gender]: String(row[FIELD_KEYS.gender] || ''),
            [FIELD_KEYS.productName]: row[FIELD_KEYS.productName] ? String(row[FIELD_KEYS.productName]) : null,
            [FIELD_KEYS.technology]: row[FIELD_KEYS.technology] ? String(row[FIELD_KEYS.technology]) : null,
            [FIELD_KEYS.colorDescription]: row[FIELD_KEYS.colorDescription]
              ? String(row[FIELD_KEYS.colorDescription])
              : null,
            [FIELD_KEYS.category]: String(row[FIELD_KEYS.category] || ''),
            [FIELD_KEYS.ecCategory]: String(row[FIELD_KEYS.ecCategory] || ''),
            [FIELD_KEYS.subCategory]: String(row[FIELD_KEYS.subCategory] || ''),
            [FIELD_KEYS.warehouseCa02]:
              parseNumericCell(row[FIELD_KEYS.warehouseCa02]),
            [FIELD_KEYS.warehouseCa17]:
              parseNumericCell(row[FIELD_KEYS.warehouseCa17]),
            [FIELD_KEYS.sapCodeAlias]: String(row[FIELD_KEYS.sapCodeAlias] || ''),
            [FIELD_KEYS.unnamed15]: row[FIELD_KEYS.unnamed15] ? String(row[FIELD_KEYS.unnamed15]) : null,
            id,
          };
        });

        resolve(processedData);
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = reject;
    reader.readAsBinaryString(file);
  });
}

export function getListingStatus(): Record<string, ListingStatus[]> {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

export function saveListingStatus(itemId: string, statuses: ListingStatus[]): void {
  try {
    const allStatuses = getListingStatus();
    allStatuses[itemId] = statuses;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(allStatuses));
  } catch (error) {
    console.error('Failed to save listing status:', error);
  }
}

type ExportColumn = {
  key: string;
  label: string;
  width: number;
};

const EXPORT_COLUMNS: ExportColumn[] = [
  { key: 'date', label: 'B2B上线日期', width: 14 },
  { key: 'sapCode', label: 'SAP款号', width: 16 },
  { key: 'productName', label: '产品名称', width: 28 },
  { key: 'category', label: '产品大类', width: 14 },
  { key: 'series', label: '系列', width: 14 },
  { key: 'season', label: '产品季', width: 12 },
  { key: 'gender', label: '性别', width: 10 },
  { key: 'retailPrice', label: '吊牌价', width: 12 },
  { key: 'ca02', label: 'CA02库存', width: 12 },
  { key: 'ca17', label: 'CA17库存', width: 12 },
  { key: 'SP', label: 'SP上架', width: 11 },
  { key: 'LZ', label: 'LZ上架', width: 11 },
  { key: 'TK', label: 'TK上架', width: 11 },
  { key: 'SE', label: 'SE上架', width: 11 },
  { key: 'MD', label: 'MD上架', width: 11 },
  { key: 'listedCount', label: '已上架平台数', width: 14 },
  { key: 'fullyListed', label: '全平台完成', width: 12 },
  { key: 'latestListedAt', label: '最近上架时间', width: 22 },
];

function buildPlatformStatusMap(statuses: ListingStatus[]): Record<Platform, ListingStatus | null> {
  return {
    SHOPEE: statuses.find((status) => status.platform === 'SHOPEE' && status.listed) || null,
    LAZADA: statuses.find((status) => status.platform === 'LAZADA' && status.listed) || null,
    TIKTOK: statuses.find((status) => status.platform === 'TIKTOK' && status.listed) || null,
    SHEIN: statuses.find((status) => status.platform === 'SHEIN' && status.listed) || null,
    MERCADO: statuses.find((status) => status.platform === 'MERCADO' && status.listed) || null,
  };
}

function formatTimestampForExport(timestamp: string | null | undefined): string {
  if (!timestamp) return '-';

  const parsed = parseTimestamp(timestamp);
  if (!parsed) return '-';

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  const hours = String(parsed.getHours()).padStart(2, '0');
  const minutes = String(parsed.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function buildExportRows(data: InventoryItem[], listingStatuses: Record<string, ListingStatus[]>) {
  return data.map((item) => {
    const statuses = (listingStatuses[item.id] || []).filter((status) => status.listed);
    const statusMap = buildPlatformStatusMap(statuses);
    const latestListedAt = statuses
      .map((status) => status.listedAt)
      .filter(Boolean)
      .sort()
      .at(-1);

    return {
      date: item[FIELD_KEYS.b2bDate] || '-',
      sapCode: item[FIELD_KEYS.sapCode] || '-',
      productName: item[FIELD_KEYS.productName] || '-',
      category: item[FIELD_KEYS.category] || '-',
      series: item[FIELD_KEYS.series] || '-',
      season: item[FIELD_KEYS.season] || '-',
      gender: item[FIELD_KEYS.gender] || '-',
      retailPrice: item[FIELD_KEYS.retailPrice] ?? '',
      ca02: item[FIELD_KEYS.warehouseCa02] ?? '',
      ca17: item[FIELD_KEYS.warehouseCa17] ?? '',
      SP: statusMap.SHOPEE ? '已上架' : '未上架',
      LZ: statusMap.LAZADA ? '已上架' : '未上架',
      TK: statusMap.TIKTOK ? '已上架' : '未上架',
      SE: statusMap.SHEIN ? '已上架' : '未上架',
      MD: statusMap.MERCADO ? '已上架' : '未上架',
      listedCount: statuses.length,
      fullyListed: statuses.length === PLATFORMS.length ? '是' : '否',
      latestListedAt: formatTimestampForExport(latestListedAt),
    };
  });
}

function applyWorksheetPresentation(
  worksheet: XLSX.WorkSheet,
  rowCount: number,
  title: string,
  exportedAt: string,
): void {
  worksheet['!cols'] = EXPORT_COLUMNS.map((column) => ({ wch: column.width }));
  worksheet['!rows'] = [{ hpt: 26 }, { hpt: 20 }, { hpt: 22 }];
  worksheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: EXPORT_COLUMNS.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: EXPORT_COLUMNS.length - 1 } },
  ];
  worksheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 2, c: 0 },
      e: { r: Math.max(2, rowCount + 2), c: EXPORT_COLUMNS.length - 1 },
    }),
  };
  (worksheet as XLSX.WorkSheet & { '!freeze'?: { xSplit?: number; ySplit?: number } })['!freeze'] = {
    xSplit: 0,
    ySplit: 3,
  };

  const titleCell = worksheet.A1;
  const metaCell = worksheet.A2;
  if (titleCell) {
    titleCell.v = title;
    titleCell.s = {
      font: { bold: true, sz: 16, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'D8EAFE' } },
      alignment: { vertical: 'center', horizontal: 'left' },
    };
  }
  if (metaCell) {
    metaCell.v = `导出时间: ${exportedAt}`;
    metaCell.s = {
      font: { sz: 10, color: { rgb: '475569' } },
      fill: { fgColor: { rgb: 'F8FAFC' } },
      alignment: { vertical: 'center', horizontal: 'left' },
    };
  }

  const headerRowIndex = 2;
  for (let col = 0; col < EXPORT_COLUMNS.length; col += 1) {
    const address = XLSX.utils.encode_cell({ r: headerRowIndex, c: col });
    const cell = worksheet[address];
    if (!cell) continue;

    cell.s = {
      font: { bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '1E3A8A' } },
      alignment: { vertical: 'center', horizontal: 'center' },
      border: {
        top: { style: 'thin', color: { rgb: 'CBD5E1' } },
        bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
      },
    };
  }

  for (let row = 3; row < rowCount + 3; row += 1) {
    for (let col = 0; col < EXPORT_COLUMNS.length; col += 1) {
      const address = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = worksheet[address];
      if (!cell) continue;

      const isNumericColumn = ['retailPrice', 'ca02', 'ca17', 'listedCount'].includes(EXPORT_COLUMNS[col].key);
      cell.s = {
        alignment: {
          vertical: 'center',
          horizontal: isNumericColumn ? 'center' : 'left',
        },
        fill: {
          fgColor: { rgb: row % 2 === 0 ? 'F8FAFC' : 'EEF4FF' },
        },
        border: {
          bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
        },
      };

      if (isNumericColumn && typeof cell.v === 'number') {
        cell.z = '0';
      }
    }
  }
}

export function exportToExcel(
  data: InventoryItem[],
  listingStatuses: Record<string, ListingStatus[]>,
  filename = 'inventory_export',
): void {
  const sortedData = [...data].sort((left, right) => {
    const leftDate = left[FIELD_KEYS.b2bDate] || '';
    const rightDate = right[FIELD_KEYS.b2bDate] || '';
    return leftDate.localeCompare(rightDate);
  });

  const rows = buildExportRows(sortedData, listingStatuses);
  const title = 'B2B商品入仓导出报表';
  const exportedAt = formatTimestampForExport(new Date().toISOString());
  const sheetData = [
    [title],
    [`导出时间: ${exportedAt}`],
    EXPORT_COLUMNS.map((column) => column.label),
    ...rows.map((row) => EXPORT_COLUMNS.map((column) => row[column.key as keyof typeof row])),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  applyWorksheetPresentation(worksheet, rows.length, title, exportedAt);
  XLSX.utils.book_append_sheet(workbook, worksheet, '商品导出');

  XLSX.writeFile(workbook, `${filename}_${formatDate(new Date())}.xlsx`);
}

export function extractFilterOptions(data: InventoryItem[]): FilterOptions {
  const categories = [...new Set(data.map((item) => item[FIELD_KEYS.category]).filter(Boolean))].sort();
  const series = [...new Set(data.map((item) => item[FIELD_KEYS.series]).filter(Boolean))].sort();
  const seasons = [...new Set(data.map((item) => item[FIELD_KEYS.season]).filter(Boolean))].sort();
  const genders = [...new Set(data.map((item) => item[FIELD_KEYS.gender]).filter(Boolean))].sort();

  const prices = data
    .map((item) => item[FIELD_KEYS.retailPrice])
    .filter((price): price is number => price !== null && !Number.isNaN(price));

  const priceRange = {
    min: prices.length > 0 ? Math.floor(Math.min(...prices)) : 0,
    max: prices.length > 0 ? Math.ceil(Math.max(...prices)) : 1000,
  };

  return { categories, series, seasons, genders, priceRange };
}

export function calculateDateRange(): { start: Date; end: Date } {
  const today = startOfDay(new Date());
  const start = new Date(today);
  const end = new Date(today);

  start.setDate(start.getDate() - 15);
  end.setDate(end.getDate() + 15);

  return { start, end };
}

export function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;

  const trimmed = dateStr.toString().trim();
  if (!trimmed || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
    return null;
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function isDateInRange(dateStr: string | null | undefined, start: Date, end: Date): boolean {
  const date = parseDate(dateStr);
  if (!date) return false;

  const normalizedDate = startOfDay(date);
  const startDate = startOfDay(start);
  const endDate = endOfDay(end);

  return normalizedDate >= startDate && normalizedDate <= endDate;
}

export function getDaysFromToday(dateStr: string | null | undefined): number {
  const date = parseDate(dateStr);
  if (!date) return Number.POSITIVE_INFINITY;

  const today = startOfDay(new Date());
  const target = startOfDay(date);
  const diffTime = target.getTime() - today.getTime();

  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

export function parseTimestamp(timestamp: string | null | undefined): Date | null {
  if (!timestamp) return null;

  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isTimestampInToday(timestamp: string | null | undefined, baseDate = new Date()): boolean {
  const parsed = parseTimestamp(timestamp);
  if (!parsed) return false;

  const start = startOfDay(baseDate);
  const end = endOfDay(baseDate);

  return parsed >= start && parsed <= end;
}

export function isTimestampInCurrentWeek(timestamp: string | null | undefined, baseDate = new Date()): boolean {
  const parsed = parseTimestamp(timestamp);
  if (!parsed) return false;

  const start = startOfWeek(baseDate);
  const end = endOfWeek(baseDate);

  return parsed >= start && parsed <= end;
}

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(23, 59, 59, 999);
  return result;
}

function startOfWeek(date: Date): Date {
  const result = startOfDay(date);
  const day = result.getDay();
  const offset = day === 0 ? 6 : day - 1;
  result.setDate(result.getDate() - offset);
  return result;
}

function endOfWeek(date: Date): Date {
  const result = startOfWeek(date);
  result.setDate(result.getDate() + 6);
  result.setHours(23, 59, 59, 999);
  return result;
}
