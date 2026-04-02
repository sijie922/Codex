<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import FilterBar from './components/FilterBar.vue';
import DataDisplay from './components/DataDisplay.vue';
import {
  FIELD_KEYS,
  PLATFORMS,
  type FilterOptions,
  type FilterState,
  type InventoryItem,
  type ListingStatus,
  type Platform,
  type ScrollState,
  type Stats,
} from './types';
import {
  calculateDateRange,
  exportToExcel,
  extractFilterOptions,
  formatDate,
  getListingStatus,
  isDateInRange,
  isTimestampInCurrentWeek,
  isTimestampInToday,
  parseDate,
  parseExcelFile,
  saveListingStatus,
} from './utils/excel';

function createDefaultFilters(): FilterState {
  const range = calculateDateRange();

  return {
    dateRange: { start: formatDate(range.start), end: formatDate(range.end) },
    category: [],
    series: [],
    season: [],
    gender: [],
    priceRange: { min: null, max: null },
    warehouse: 'CA02',
    listingPlatform: null,
    listingFilter: null,
    searchText: '',
    searchField: FIELD_KEYS.sapCode,
    searchMode: 'fuzzy',
  };
}

const rawData = ref<InventoryItem[]>([]);
const isLoading = ref(false);
const hasData = ref(false);
const errorMessage = ref('');
const theme = ref<'dark' | 'light'>('dark');

const filters = ref<FilterState>(createDefaultFilters());
const scrollState = ref<ScrollState>({
  isScrolling: true,
  speed: 0.5,
  currentPage: 0,
});
const filterOptions = ref<FilterOptions>({
  categories: [],
  series: [],
  seasons: [],
  genders: [],
  priceRange: { min: 0, max: 1000 },
});
const listingStatuses = ref<Record<string, ListingStatus[]>>({});

onMounted(() => {
  listingStatuses.value = getListingStatus();
  const savedTheme = localStorage.getItem('inventory-dashboard-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    theme.value = savedTheme;
  }
  document.documentElement.dataset.theme = theme.value;
  document.body.dataset.theme = theme.value;
});

watch(theme, (nextTheme) => {
  localStorage.setItem('inventory-dashboard-theme', nextTheme);
  document.documentElement.dataset.theme = nextTheme;
  document.body.dataset.theme = nextTheme;
});

function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
}

async function handleFileUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  isLoading.value = true;
  errorMessage.value = '';

  try {
    const data = await parseExcelFile(file);
    rawData.value = data;
    filterOptions.value = extractFilterOptions(data);
    listingStatuses.value = getListingStatus();
    hasData.value = data.length > 0;
  } catch (error) {
    errorMessage.value = '文件解析失败，请检查 Excel 文件格式。';
    console.error(error);
  } finally {
    isLoading.value = false;
    input.value = '';
  }
}

function handleFilterChange(newFilters: FilterState) {
  filters.value = newFilters;
}

function handleReset() {
  filters.value = createDefaultFilters();
}

function handleExport() {
  if (filteredData.value.length === 0) return;
  exportToExcel(filteredData.value, listingStatuses.value, 'B2B商品入仓信息');
}

function handleSearch() {
  // 搜索通过响应式过滤即时生效。
}

function handleScrollToggle() {
  scrollState.value.isScrolling = !scrollState.value.isScrolling;
}

function handleSpeedChange(speed: number) {
  scrollState.value.speed = speed;
}

function togglePlatformStatus(itemId: string, platform: Platform) {
  const currentStatuses = listingStatuses.value[itemId] || [];
  const existingIndex = currentStatuses.findIndex((status) => status.platform === platform);

  let nextStatuses: ListingStatus[];
  if (existingIndex >= 0) {
    nextStatuses = currentStatuses.filter((status) => status.platform !== platform);
  } else {
    nextStatuses = [
      ...currentStatuses,
      {
        platform,
        listed: true,
        listedAt: new Date().toISOString(),
      },
    ];
  }

  listingStatuses.value = {
    ...listingStatuses.value,
    [itemId]: nextStatuses,
  };

  saveListingStatus(itemId, nextStatuses);
}

const filteredData = computed(() => {
  if (!rawData.value.length) return [];

  const startDate = parseDate(filters.value.dateRange.start);
  const endDate = parseDate(filters.value.dateRange.end);
  if (!startDate || !endDate) return [];

  return rawData.value
    .filter((item) => {
      const stockValue = item[filters.value.warehouse];
      if (stockValue === null || stockValue === undefined || stockValue <= 0) {
        return false;
      }

      const itemDate = item[FIELD_KEYS.b2bDate];
      if (!itemDate || !isDateInRange(itemDate, startDate, endDate)) {
        return false;
      }

      if (filters.value.category.length > 0 && !filters.value.category.includes(item[FIELD_KEYS.category])) {
        return false;
      }

      if (filters.value.series.length > 0 && !filters.value.series.includes(item[FIELD_KEYS.series])) {
        return false;
      }

      if (filters.value.season.length > 0 && !filters.value.season.includes(item[FIELD_KEYS.season])) {
        return false;
      }

      if (filters.value.gender.length > 0 && !filters.value.gender.includes(item[FIELD_KEYS.gender])) {
        return false;
      }

      const price = item[FIELD_KEYS.retailPrice];
      if (filters.value.priceRange.min !== null && price !== null && price < filters.value.priceRange.min) {
        return false;
      }

      if (filters.value.priceRange.max !== null && price !== null && price > filters.value.priceRange.max) {
        return false;
      }

      if (filters.value.listingPlatform && filters.value.listingFilter) {
        const isListedOnPlatform = (listingStatuses.value[item.id] || []).some(
          (status) => status.listed && status.platform === filters.value.listingPlatform,
        );

        if (filters.value.listingFilter === 'listed' && !isListedOnPlatform) {
          return false;
        }

        if (filters.value.listingFilter === 'unlisted' && isListedOnPlatform) {
          return false;
        }
      }

      if (filters.value.searchText) {
        const searchText = filters.value.searchText.trim().toLowerCase();
        const fieldValue = item[filters.value.searchField]?.toString().toLowerCase() || '';

        if (filters.value.searchMode === 'exact') {
          if (fieldValue !== searchText) return false;
        } else if (!fieldValue.includes(searchText)) {
          return false;
        }
      }

      return true;
    })
    .sort((left, right) => {
      const leftDate = left[FIELD_KEYS.b2bDate] || '9999-12-31';
      const rightDate = right[FIELD_KEYS.b2bDate] || '9999-12-31';
      return leftDate.localeCompare(rightDate);
    });
});

const stats = computed((): Stats => {
  const byPlatform: Record<Platform, number> = {
    SHOPEE: 0,
    LAZADA: 0,
    TIKTOK: 0,
    SHEIN: 0,
    MERCADO: 0,
  };
  const todayByPlatform: Record<Platform, number> = {
    SHOPEE: 0,
    LAZADA: 0,
    TIKTOK: 0,
    SHEIN: 0,
    MERCADO: 0,
  };
  const thisWeekByPlatform: Record<Platform, number> = {
    SHOPEE: 0,
    LAZADA: 0,
    TIKTOK: 0,
    SHEIN: 0,
    MERCADO: 0,
  };

  let today = 0;
  let thisWeek = 0;
  let fullyListed = 0;
  const now = new Date();

  for (const item of filteredData.value) {
    const activeStatuses = (listingStatuses.value[item.id] || []).filter((status) => status.listed);

    for (const status of activeStatuses) {
      byPlatform[status.platform] += 1;

      if (isTimestampInToday(status.listedAt, now)) {
        today += 1;
        todayByPlatform[status.platform] += 1;
      }

      if (isTimestampInCurrentWeek(status.listedAt, now)) {
        thisWeek += 1;
        thisWeekByPlatform[status.platform] += 1;
      }
    }

    const listedPlatforms = new Set(activeStatuses.map((status) => status.platform));
    if (listedPlatforms.size === PLATFORMS.length) {
      fullyListed += 1;
    }
  }

  return {
    total: filteredData.value.length,
    today,
    thisWeek,
    byPlatform,
    todayByPlatform,
    thisWeekByPlatform,
    fullyListed,
  };
});
</script>

<template>
  <div class="app-shell flex h-screen flex-col" :class="theme === 'light' ? 'theme-light' : 'theme-dark'">
    <FilterBar
      :theme="theme"
      :filters="filters"
      :filter-options="filterOptions"
      :has-data="hasData"
      :scroll-state="scrollState"
      :stats="stats"
      @update:filters="handleFilterChange"
      @reset="handleReset"
      @export="handleExport"
      @upload="handleFileUpload"
      @search="handleSearch"
      @toggle-scroll="handleScrollToggle"
      @change-speed="handleSpeedChange"
      @toggle-theme="toggleTheme"
    />

    <div v-if="errorMessage" class="mx-4 mt-2">
      <div class="rounded-lg border border-red-500/50 bg-red-500/20 px-4 py-2 text-sm text-red-400">
        {{ errorMessage }}
      </div>
    </div>

    <div class="flex-1 overflow-hidden">
      <DataDisplay
        v-if="hasData"
        :theme="theme"
        :data="filteredData"
        :scroll-state="scrollState"
        :warehouse="filters.warehouse"
        :listing-statuses="listingStatuses"
        @toggle-platform="togglePlatformStatus"
      />

      <div v-else class="flex h-full items-center justify-center">
        <div class="text-center">
          <div class="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-slate-800/50">
            <svg class="h-12 w-12 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.5"
                d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <h2 class="mb-2 text-xl font-semibold text-slate-300">暂无数据</h2>
          <p class="mb-6 text-slate-500">请导入 Excel 文件开始使用。</p>
          <label class="btn btn-primary inline-flex cursor-pointer">
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            导入 Excel
            <input type="file" accept=".xlsx,.xls,.csv" class="hidden" @change="handleFileUpload" />
          </label>
        </div>
      </div>
    </div>

    <div v-if="isLoading" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div class="flex flex-col items-center rounded-xl bg-slate-800 p-8">
        <div class="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
        <p class="text-slate-300">正在解析文件...</p>
      </div>
    </div>
  </div>
</template>
