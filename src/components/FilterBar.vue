<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import {
  FIELD_KEYS,
  PLATFORMS,
  PLATFORM_SHORTS,
  type FilterOptions,
  type FilterState,
  type Platform,
  type ScrollState,
  type Stats,
} from '../types';

type MultiFilterKey = 'category' | 'series' | 'season' | 'gender';
type DropdownKey = MultiFilterKey | 'searchField' | 'listingPlatform';

const props = defineProps<{
  theme: 'dark' | 'light';
  filters: FilterState;
  filterOptions: FilterOptions;
  hasData: boolean;
  scrollState: ScrollState;
  stats: Stats;
}>();

const emit = defineEmits<{
  (e: 'update:filters', filters: FilterState): void;
  (e: 'reset'): void;
  (e: 'export'): void;
  (e: 'upload', event: Event): void;
  (e: 'search'): void;
  (e: 'toggle-scroll'): void;
  (e: 'change-speed', speed: number): void;
  (e: 'toggle-theme'): void;
}>();

const isExpanded = ref(true);
const activeStatsPanel = ref<'today' | 'week' | null>(null);
const openDropdowns = ref<Set<DropdownKey>>(new Set());
const speedOptions = [0.5, 1, 1.5, 2];
const startDateInput = ref<HTMLInputElement | null>(null);
const endDateInput = ref<HTMLInputElement | null>(null);

const multiDropdowns: Record<MultiFilterKey, { label: string; options: () => string[] }> = {
  category: { label: '产品大类', options: () => props.filterOptions.categories },
  series: { label: '系列', options: () => props.filterOptions.series },
  season: { label: '产品季', options: () => props.filterOptions.seasons },
  gender: { label: '性别', options: () => props.filterOptions.genders },
};

const searchFieldOptions: Array<{ value: FilterState['searchField']; label: string }> = [
  { value: FIELD_KEYS.sapCode, label: '款号' },
  { value: FIELD_KEYS.productName, label: '品名' },
];

const platformOptions: Array<{ value: Platform; label: string }> = PLATFORMS.map((platform) => ({
  value: platform,
  label: PLATFORM_SHORTS[platform],
}));

function handleClickOutside(event: MouseEvent) {
  const target = event.target as Node;
  const nextOpenDropdowns = new Set(openDropdowns.value);

  for (const key of nextOpenDropdowns) {
    const element = document.getElementById(`dropdown-${key}`);
    if (element && !element.contains(target)) {
      nextOpenDropdowns.delete(key);
    }
  }

  openDropdowns.value = nextOpenDropdowns;

  const statsElement = document.getElementById('stats-panels');
  if (!statsElement?.contains(target)) {
    activeStatsPanel.value = null;
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside));
onUnmounted(() => document.removeEventListener('click', handleClickOutside));

function toggleDropdown(name: DropdownKey, event: Event) {
  event.stopPropagation();

  const nextOpenDropdowns = new Set<DropdownKey>();
  if (!openDropdowns.value.has(name)) {
    nextOpenDropdowns.add(name);
  }

  openDropdowns.value = nextOpenDropdowns;
}

function toggleMultiItem(type: MultiFilterKey, value: string) {
  const currentValues = [...props.filters[type]];
  const currentIndex = currentValues.indexOf(value);

  if (currentIndex === -1) {
    currentValues.push(value);
  } else {
    currentValues.splice(currentIndex, 1);
  }

  emit('update:filters', { ...props.filters, [type]: currentValues });
}

function updateSingleSelect(key: 'searchField' | 'listingPlatform', value: FilterState['searchField'] | Platform | null) {
  emit('update:filters', { ...props.filters, [key]: value });
  openDropdowns.value = new Set();
}

function toggleStatsPanel(panel: 'today' | 'week') {
  activeStatsPanel.value = activeStatsPanel.value === panel ? null : panel;
}

function formatDateValue(value: string | null): string {
  if (!value) return '选择日期';

  const [year, month, day] = value.split('-');
  return `${month}/${day}/${year}`;
}

function openDatePicker(target: 'start' | 'end') {
  const input = target === 'start' ? startDateInput.value : endDateInput.value;
  if (!input) return;

  input.showPicker?.();
  input.focus();
}
</script>

<template>
  <header class="filter-bar shrink-0 border-b" :class="theme === 'light' ? 'filter-bar-light' : 'filter-bar-dark'">
    <div class="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="theme-toggle-button"
          :title="theme === 'light' ? '切换深色主题' : '切换亮色主题'"
          @click="emit('toggle-theme')"
        >
          <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 19h16M6 16l4-5 3 3 5-7" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 7h-3m3 0v3" />
          </svg>
        </button>

        <div class="min-w-0">
          <h1 class="header-title text-lg font-semibold">B2B商品入仓看板</h1>
          <p class="header-subtitle text-xs">点击左侧图表切换亮色 / 暗色主题</p>
        </div>
      </div>

      <div v-if="hasData" id="stats-panels" class="hidden items-center gap-3 xl:flex">
        <div class="stat-card text-center">
          <div class="stat-value text-xl font-bold">{{ stats.total }}</div>
          <div class="stat-label text-xs">筛选商品</div>
        </div>
        <div class="stat-divider h-8 w-px"></div>

        <div class="relative">
          <div class="stat-card cursor-pointer text-center" @click.stop="toggleStatsPanel('today')">
            <div class="text-xl font-bold text-cyan-400">{{ stats.today }}</div>
            <div class="stat-label text-xs">今日上架平台数</div>
          </div>
          <div v-if="activeStatsPanel === 'today'" class="stats-popover absolute left-0 top-full z-50 mt-2 min-w-[176px] rounded-xl border p-2 shadow-2xl backdrop-blur">
            <div v-for="platform in PLATFORMS" :key="platform" class="stats-popover-row">
              <span class="stats-popover-short">{{ PLATFORM_SHORTS[platform] }}</span>
              <span class="stats-popover-name">{{ platform }}</span>
              <span class="stats-popover-value">{{ stats.todayByPlatform[platform] || 0 }}</span>
            </div>
          </div>
        </div>

        <div class="stat-divider h-8 w-px"></div>

        <div class="relative">
          <div class="stat-card cursor-pointer text-center" @click.stop="toggleStatsPanel('week')">
            <div class="text-xl font-bold text-orange-400">{{ stats.thisWeek }}</div>
            <div class="stat-label text-xs">本周上架平台数</div>
          </div>
          <div v-if="activeStatsPanel === 'week'" class="stats-popover absolute left-0 top-full z-50 mt-2 min-w-[176px] rounded-xl border p-2 shadow-2xl backdrop-blur">
            <div v-for="platform in PLATFORMS" :key="platform" class="stats-popover-row">
              <span class="stats-popover-short">{{ PLATFORM_SHORTS[platform] }}</span>
              <span class="stats-popover-name">{{ platform }}</span>
              <span class="stats-popover-value">{{ stats.thisWeekByPlatform[platform] || 0 }}</span>
            </div>
          </div>
        </div>

        <div class="stat-divider h-8 w-px"></div>

        <div class="stat-card text-center">
          <div class="text-xl font-bold text-green-400">{{ stats.fullyListed }}</div>
          <div class="stat-label text-xs">全平台完成商品数</div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="icon-action"
          :class="{ 'is-collapsed': !isExpanded }"
          :title="isExpanded ? '隐藏筛选区' : '展开筛选区'"
          @click="isExpanded = !isExpanded"
        >
          <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
            />
          </svg>
        </button>

        <label class="header-button header-button-primary cursor-pointer">
          <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
            />
          </svg>
          <span>导入</span>
          <input type="file" accept=".xlsx,.xls,.csv" class="hidden" @change="emit('upload', $event)" />
        </label>

        <button v-if="hasData" type="button" class="header-button header-button-secondary" @click="emit('export')">
          <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
          <span>导出</span>
        </button>
      </div>
    </div>

    <Transition name="slide">
      <div v-if="isExpanded && hasData" class="filter-panel border-t px-4 pb-4 pt-3">
        <div class="mb-3 flex flex-wrap items-end gap-3">
          <div class="flex items-center gap-2">
            <label class="filter-label">日期</label>
            <button class="picker-trigger w-36" type="button" @click="openDatePicker('start')">
              <span>{{ formatDateValue(filters.dateRange.start) }}</span>
              <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10m-11 9h12a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2v11a2 2 0 002 2z" />
              </svg>
              <input
                ref="startDateInput"
                type="date"
                class="date-input-overlay"
                :value="filters.dateRange.start || ''"
                @input="
                  emit('update:filters', {
                    ...filters,
                    dateRange: { ...filters.dateRange, start: ($event.target as HTMLInputElement).value || null },
                  })
                "
              />
            </button>
            <span class="filter-separator">-</span>
            <button class="picker-trigger w-36" type="button" @click="openDatePicker('end')">
              <span>{{ formatDateValue(filters.dateRange.end) }}</span>
              <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10m-11 9h12a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2v11a2 2 0 002 2z" />
              </svg>
              <input
                ref="endDateInput"
                type="date"
                class="date-input-overlay"
                :value="filters.dateRange.end || ''"
                @input="
                  emit('update:filters', {
                    ...filters,
                    dateRange: { ...filters.dateRange, end: ($event.target as HTMLInputElement).value || null },
                  })
                "
              />
            </button>
          </div>

          <div class="flex items-center gap-2">
            <label class="filter-label">仓位</label>
            <div class="segmented">
              <button
                type="button"
                class="segment-button"
                :class="filters.warehouse === 'CA02' ? 'segment-active-blue' : 'segment-idle'"
                @click="emit('update:filters', { ...filters, warehouse: 'CA02' })"
              >
                CA02
              </button>
              <button
                type="button"
                class="segment-button"
                :class="filters.warehouse === 'CA17' ? 'segment-active-purple' : 'segment-idle'"
                @click="emit('update:filters', { ...filters, warehouse: 'CA17' })"
              >
                CA17
              </button>
            </div>
          </div>

          <div class="flex min-w-[320px] flex-1 items-center gap-2">
            <input
              type="text"
              placeholder="输入关键词搜索..."
              class="filter-field h-10 flex-1 px-3 text-sm"
              :value="filters.searchText"
              @input="emit('update:filters', { ...filters, searchText: ($event.target as HTMLInputElement).value })"
              @keyup.enter="emit('search')"
            />

            <div id="dropdown-searchField" class="relative">
              <button type="button" class="picker-trigger w-28" @click="toggleDropdown('searchField', $event)">
                <span>{{ filters.searchField === FIELD_KEYS.sapCode ? '款号' : '品名' }}</span>
                <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <Transition name="dropdown">
                <div v-if="openDropdowns.has('searchField')" class="dropdown-panel absolute left-0 top-full z-50 mt-1 min-w-[112px]" @click.stop>
                  <button
                    v-for="option in searchFieldOptions"
                    :key="option.value"
                    type="button"
                    class="dropdown-option"
                    :class="{ 'dropdown-option-active': filters.searchField === option.value }"
                    @click="updateSingleSelect('searchField', option.value)"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </Transition>
            </div>

            <div class="segmented">
              <button
                type="button"
                class="segment-button px-3"
                :class="filters.searchMode === 'fuzzy' ? 'segment-active-blue' : 'segment-idle'"
                @click="emit('update:filters', { ...filters, searchMode: 'fuzzy' })"
              >
                模糊
              </button>
              <button
                type="button"
                class="segment-button px-3"
                :class="filters.searchMode === 'exact' ? 'segment-active-blue' : 'segment-idle'"
                @click="emit('update:filters', { ...filters, searchMode: 'exact' })"
              >
                精准
              </button>
            </div>

            <button type="button" class="header-button header-button-primary h-10 px-4" @click="emit('search')">搜索</button>
          </div>

          <button type="button" class="header-button header-button-ghost h-10 px-3 text-sm" @click="emit('reset')">重置</button>
        </div>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="filter-group-main flex flex-wrap items-center gap-x-3 gap-y-2">
            <div v-for="(config, key) in multiDropdowns" :key="key" class="flex items-center gap-2">
              <label class="filter-label">{{ config.label }}</label>
              <div :id="`dropdown-${key}`" class="relative">
                <button type="button" class="picker-trigger filter-compact-trigger" @click="toggleDropdown(key, $event)">
                  <span :class="props.filters[key].length ? 'text-current' : 'trigger-placeholder'">
                    {{ props.filters[key].length ? `已选 ${props.filters[key].length}` : '全部' }}
                  </span>
                  <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <Transition name="dropdown">
                  <div v-if="openDropdowns.has(key)" class="dropdown-panel dropdown-panel-compact absolute left-0 top-full z-50 mt-1" @click.stop>
                    <label v-for="option in config.options()" :key="option" class="dropdown-option dropdown-option-check">
                      <input
                        type="checkbox"
                        class="h-4 w-4 rounded border-slate-400/50"
                        :checked="props.filters[key].includes(option)"
                        @change="toggleMultiItem(key, option)"
                      />
                      <span class="truncate">{{ option }}</span>
                    </label>
                  </div>
                </Transition>
              </div>
              <button
                v-if="props.filters[key].length > 0"
                type="button"
                class="clear-button"
                @click="emit('update:filters', { ...filters, [key]: [] })"
              >
                清除
              </button>
            </div>

            <div class="flex items-center gap-2">
              <label class="filter-label">价格</label>
              <input
                type="number"
                placeholder="最低"
                class="filter-field h-10 w-24 px-3 text-sm"
                :value="filters.priceRange.min || ''"
                @input="
                  emit('update:filters', {
                    ...filters,
                    priceRange: {
                      ...filters.priceRange,
                      min: ($event.target as HTMLInputElement).value
                        ? parseFloat(($event.target as HTMLInputElement).value)
                        : null,
                    },
                  })
                "
              />
              <span class="filter-separator">-</span>
              <input
                type="number"
                placeholder="最高"
                class="filter-field h-10 w-24 px-3 text-sm"
                :value="filters.priceRange.max || ''"
                @input="
                  emit('update:filters', {
                    ...filters,
                    priceRange: {
                      ...filters.priceRange,
                      max: ($event.target as HTMLInputElement).value
                        ? parseFloat(($event.target as HTMLInputElement).value)
                        : null,
                    },
                  })
                "
              />
            </div>

            <div class="flex items-center gap-2">
              <label class="filter-label">平台状态</label>
              <div id="dropdown-listingPlatform" class="relative">
                <button type="button" class="picker-trigger filter-platform-trigger" @click="toggleDropdown('listingPlatform', $event)">
                  <span :class="filters.listingPlatform ? 'text-current' : 'trigger-placeholder'">
                    {{ filters.listingPlatform ? PLATFORM_SHORTS[filters.listingPlatform] : '全部平台' }}
                  </span>
                  <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <Transition name="dropdown">
                  <div v-if="openDropdowns.has('listingPlatform')" class="dropdown-panel dropdown-panel-platform absolute left-0 top-full z-50 mt-1" @click.stop>
                    <button
                      type="button"
                      class="dropdown-option"
                      :class="{ 'dropdown-option-active': !filters.listingPlatform }"
                      @click="updateSingleSelect('listingPlatform', null)"
                    >
                      全部平台
                    </button>
                    <button
                      v-for="platform in platformOptions"
                      :key="platform.value"
                      type="button"
                      class="dropdown-option"
                      :class="{ 'dropdown-option-active': filters.listingPlatform === platform.value }"
                      @click="updateSingleSelect('listingPlatform', platform.value)"
                    >
                      {{ platform.label }}
                    </button>
                  </div>
                </Transition>
              </div>

              <div class="segmented status-toggle">
                <button
                  type="button"
                  class="segment-button px-4"
                  :class="filters.listingFilter === 'listed' ? 'segment-active-blue' : 'segment-idle'"
                  @click="
                    emit('update:filters', {
                      ...filters,
                      listingFilter: filters.listingFilter === 'listed' ? null : 'listed',
                    })
                  "
                >
                  已上架
                </button>
                <button
                  type="button"
                  class="segment-button px-4"
                  :class="filters.listingFilter === 'unlisted' ? 'segment-active-orange' : 'segment-idle'"
                  @click="
                    emit('update:filters', {
                      ...filters,
                      listingFilter: filters.listingFilter === 'unlisted' ? null : 'unlisted',
                    })
                  "
                >
                  未上架
                </button>
              </div>
            </div>
          </div>

          <div class="speed-module ml-auto flex items-center gap-3 rounded-xl border px-3 py-2 shadow-lg backdrop-blur">
            <div class="flex items-center gap-1">
              <span class="mr-1 text-xs uppercase tracking-[0.18em] speed-label">速度</span>
              <button
                v-for="speed in speedOptions"
                :key="speed"
                type="button"
                class="speed-chip"
                :class="scrollState.speed === speed ? 'speed-chip-active' : 'speed-chip-idle'"
                @click="emit('change-speed', speed)"
              >
                {{ speed }}x
              </button>
            </div>

            <div class="speed-divider h-6 w-px"></div>

            <button
              type="button"
              class="scroll-toggle"
              :class="scrollState.isScrolling ? 'scroll-toggle-pause' : 'scroll-toggle-play'"
              @click="emit('toggle-scroll')"
            >
              <svg v-if="scrollState.isScrolling" class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <svg v-else class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{{ scrollState.isScrolling ? '滚动中' : '已暂停' }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </header>
</template>

<style scoped>
.filter-bar {
  --bar-bg: rgba(15, 23, 42, 0.92);
  --bar-border: rgba(71, 85, 105, 0.38);
  --panel-border: rgba(71, 85, 105, 0.3);
  --surface-bg: linear-gradient(180deg, rgba(15, 23, 42, 0.62), rgba(15, 23, 42, 0.46));
  --surface-border: rgba(71, 85, 105, 0.9);
  --surface-shadow:
    inset 0 1px 0 rgba(148, 163, 184, 0.04),
    0 8px 18px rgba(2, 6, 23, 0.12);
  --popover-bg: rgba(15, 23, 42, 0.88);
  --popover-border: rgba(71, 85, 105, 0.72);
  --text-main: rgb(241 245 249);
  --text-muted: rgb(148 163 184);
  --text-soft: rgb(100 116 139);
  --divider: rgba(71, 85, 105, 0.8);
  --ghost-hover: rgba(30, 41, 59, 0.78);
  --button-secondary-bg: rgba(30, 41, 59, 0.88);
  --button-secondary-hover: rgba(51, 65, 85, 0.98);
  --speed-module-bg: rgba(15, 23, 42, 0.82);
  --speed-module-border: rgba(71, 85, 105, 0.64);
  border-color: var(--bar-border);
  background:
    radial-gradient(circle at top left, rgba(59, 130, 246, 0.14), transparent 28%),
    radial-gradient(circle at top right, rgba(6, 182, 212, 0.1), transparent 26%),
    var(--bar-bg);
  transition: background-color 0.25s ease, border-color 0.25s ease, color 0.25s ease;
}

.filter-bar-dark {
  color: var(--text-main);
}

.filter-bar-light {
  --bar-bg: rgba(255, 255, 255, 0.94);
  --bar-border: rgba(148, 163, 184, 0.32);
  --panel-border: rgba(148, 163, 184, 0.24);
  --surface-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(241, 245, 249, 0.92));
  --surface-border: rgba(191, 219, 254, 0.9);
  --surface-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.7),
    0 10px 22px rgba(148, 163, 184, 0.18);
  --popover-bg: rgba(255, 255, 255, 0.96);
  --popover-border: rgba(191, 219, 254, 0.92);
  --text-main: rgb(15 23 42);
  --text-muted: rgb(71 85 105);
  --text-soft: rgb(100 116 139);
  --divider: rgba(191, 219, 254, 0.95);
  --ghost-hover: rgba(226, 232, 240, 0.82);
  --button-secondary-bg: rgba(241, 245, 249, 0.98);
  --button-secondary-hover: rgba(226, 232, 240, 1);
  --speed-module-bg: rgba(255, 255, 255, 0.88);
  --speed-module-border: rgba(191, 219, 254, 0.84);
  color: var(--text-main);
}

.header-title {
  color: var(--text-main);
}

.header-subtitle,
.stat-label,
.speed-label,
.filter-label,
.clear-button,
.trigger-placeholder,
.stats-popover-name {
  color: var(--text-muted);
}

.theme-toggle-button,
.icon-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 0.75rem;
  color: white;
  box-shadow: 0 8px 18px rgba(37, 99, 235, 0.16);
  transition: transform 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease;
}

.theme-toggle-button {
  height: 2.4rem;
  width: 2.4rem;
  background: linear-gradient(135deg, rgb(37 99 235), rgb(6 182 212));
}

.theme-toggle-button:hover,
.icon-action:hover {
  transform: translateY(-1px);
}

.filter-bar-light .theme-toggle-button {
  box-shadow: 0 14px 28px rgba(59, 130, 246, 0.18);
}

.icon-action {
  height: 2.4rem;
  width: 2.4rem;
  border-color: var(--surface-border);
  background: var(--surface-bg);
  color: var(--text-main);
  box-shadow: var(--surface-shadow);
}

.icon-action.is-collapsed {
  background: var(--ghost-hover);
}

.header-button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.35rem;
  padding: 0.55rem 0.9rem;
  border-radius: 0.75rem;
  font-size: 0.8125rem;
  font-weight: 600;
  transition: transform 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
}

.header-button:hover {
  transform: translateY(-1px);
}

.header-button-primary {
  background: linear-gradient(135deg, rgb(37 99 235), rgb(14 165 233));
  color: white;
  box-shadow: 0 8px 18px rgba(37, 99, 235, 0.18);
}

.header-button-secondary {
  background: var(--button-secondary-bg);
  color: var(--text-main);
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
}

.header-button-secondary:hover,
.header-button-ghost:hover {
  background: var(--button-secondary-hover);
}

.header-button-ghost {
  background: transparent;
  color: var(--text-muted);
}

.stat-card,
.stat-value {
  color: var(--text-main);
}

.stat-divider,
.speed-divider {
  background: var(--divider);
}

.stats-popover {
  border-color: var(--popover-border);
  background: var(--popover-bg);
}

.stats-popover-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-radius: 0.75rem;
  padding: 0.4rem 0.55rem;
}

.stats-popover-row:hover {
  background: var(--ghost-hover);
}

.stats-popover-short {
  width: 2rem;
  color: var(--text-main);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.stats-popover-value {
  color: var(--text-main);
  font-weight: 600;
}

.filter-panel {
  border-color: var(--panel-border);
}

.filter-label {
  display: flex;
  width: 68px;
  height: 2.5rem;
  align-items: center;
  justify-content: flex-end;
  white-space: nowrap;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.filter-separator {
  color: var(--text-soft);
}

.filter-field,
.picker-trigger {
  border: 1px solid var(--surface-border);
  background: var(--surface-bg);
  color: var(--text-main);
  border-radius: 0.8rem;
  box-shadow: var(--surface-shadow);
  font-weight: 500;
  backdrop-filter: blur(12px);
}

.filter-field::placeholder {
  color: var(--text-soft);
}

.filter-field:focus {
  outline: none;
  border-color: rgba(96, 165, 250, 0.9);
  box-shadow:
    0 0 0 1px rgba(96, 165, 250, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.picker-trigger {
  position: relative;
  display: flex;
  height: 2.5rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0 0.75rem;
  font-size: 0.875rem;
  text-align: left;
}

.date-input-overlay {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.segmented {
  display: flex;
  overflow: hidden;
  border-radius: 0.72rem;
  border: 1px solid var(--surface-border);
  background: var(--surface-bg);
  box-shadow: var(--surface-shadow);
  backdrop-filter: blur(12px);
}

.segment-button {
  display: inline-flex;
  min-width: 3.4rem;
  height: 2.25rem;
  padding: 0 0.9rem;
  align-items: center;
  justify-content: center;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-muted);
  transition: background-color 0.18s ease, color 0.18s ease;
}

.segment-idle:hover {
  background: var(--ghost-hover);
}

.segment-active-blue {
  background: rgba(59, 130, 246, 0.18);
  color: rgb(37 99 235);
}

.segment-active-purple {
  background: rgba(147, 51, 234, 0.18);
  color: rgb(147 51 234);
}

.segment-active-orange {
  background: rgba(249, 115, 22, 0.16);
  color: rgb(234 88 12);
}

.dropdown-panel {
  overflow: hidden;
  border-radius: 0.85rem;
  border: 1px solid var(--popover-border);
  background: var(--popover-bg);
  padding: 0.25rem;
  box-shadow: 0 18px 36px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(16px);
}

.dropdown-option {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.55rem;
  border-radius: 0.65rem;
  padding: 0.55rem 0.75rem;
  font-size: 0.875rem;
  color: var(--text-main);
  text-align: left;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.dropdown-option:hover {
  background: var(--ghost-hover);
}

.dropdown-option-active {
  background: rgba(37, 99, 235, 0.14);
  color: rgb(37 99 235);
}

.dropdown-option-check input {
  accent-color: rgb(37 99 235);
}

.filter-group-main {
  flex: 1 1 980px;
  min-width: 0;
}

.filter-compact-trigger {
  width: 7.8rem;
}

.filter-platform-trigger {
  width: 7.6rem;
}

.dropdown-panel-compact {
  width: 7.8rem;
  max-height: 14rem;
  overflow-y: auto;
}

.dropdown-panel-platform {
  width: 7.6rem;
  max-height: 12rem;
  overflow-y: auto;
}

.status-toggle {
  flex-shrink: 0;
}

.clear-button {
  display: inline-flex;
  height: 2.5rem;
  align-items: center;
  font-size: 0.75rem;
  font-weight: 600;
}

.speed-module {
  flex: 0 0 auto;
  white-space: nowrap;
  border-color: var(--speed-module-border);
  background: var(--speed-module-bg);
}

.speed-chip {
  border-radius: 0.7rem;
  padding: 0.4rem 0.7rem;
  font-size: 0.75rem;
  font-weight: 700;
  transition: background-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
}

.speed-chip:hover {
  transform: translateY(-1px);
}

.speed-chip-active {
  background: rgba(59, 130, 246, 0.18);
  color: rgb(37 99 235);
}

.speed-chip-idle {
  color: var(--text-muted);
}

.speed-chip-idle:hover {
  background: var(--ghost-hover);
}

.scroll-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border-radius: 0.8rem;
  padding: 0.45rem 0.75rem;
  font-size: 0.875rem;
  font-weight: 600;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.scroll-toggle:hover {
  transform: translateY(-1px);
}

.scroll-toggle-pause {
  background: rgba(249, 115, 22, 0.14);
  color: rgb(234 88 12);
  box-shadow: inset 0 0 0 1px rgba(249, 115, 22, 0.16);
}

.scroll-toggle-play {
  background: rgba(34, 211, 238, 0.16);
  color: rgb(14 116 144);
  box-shadow: inset 0 0 0 1px rgba(34, 211, 238, 0.2);
}

.dropdown-panel::-webkit-scrollbar {
  width: 8px;
}

.dropdown-panel::-webkit-scrollbar-track {
  background: transparent;
}

.dropdown-panel::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.5);
}

@media (max-width: 1680px) {
  .filter-label {
    width: 60px;
  }

  .filter-compact-trigger,
  .dropdown-panel-compact {
    width: 7.2rem;
  }
}

@media (max-width: 1480px) {
  .speed-module {
    margin-left: 0;
  }
}

.slide-enter-active,
.slide-leave-active {
  transition: all 0.3s ease;
}

.slide-enter-from,
.slide-leave-to {
  opacity: 0;
}

.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.18s ease;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
