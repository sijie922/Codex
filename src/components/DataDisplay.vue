<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type ComponentPublicInstance } from 'vue';
import { FIELD_KEYS, PLATFORMS, PLATFORM_SHORTS, type InventoryItem, type ListingStatus, type Platform, type ScrollState } from '../types';
import { getDaysFromToday, parseDate } from '../utils/excel';

type RowBadgeTone = 'today' | 'tomorrow' | 'yesterday' | 'offset' | 'none';

type RowBadge = {
  text: string;
  tone: RowBadgeTone;
};

type RowViewModel = {
  item: InventoryItem;
  dateDisplay: string;
  dayBadge: RowBadge;
  rowClass: string;
  stockValue: number | null;
  genderClass: string;
  priceDisplay: string;
  listedPlatforms: Set<Platform>;
};

const props = defineProps<{
  theme: 'dark' | 'light';
  data: InventoryItem[];
  scrollState: ScrollState;
  warehouse: 'CA02' | 'CA17';
  listingStatuses: Record<string, ListingStatus[]>;
}>();

const emit = defineEmits<{
  (e: 'toggle-platform', itemId: string, platform: Platform): void;
}>();

const scrollViewport = ref<HTMLDivElement | null>(null);
const primarySection = ref<HTMLDivElement | null>(null);

let animationId: number | null = null;
let currentOffset = 0;
const renderedOffset = ref(0);

const shouldLoop = computed(() => props.scrollState.isScrolling && props.data.length > 1);
const sectionCopies = computed(() => (shouldLoop.value ? [0, 1] : [0]));
const scrollPixelsPerSecond = computed(() => 40 * props.scrollState.speed);
const trackStyle = computed(() =>
  props.scrollState.isScrolling
    ? {
        transform: `translate3d(0, -${renderedOffset.value.toFixed(2)}px, 0)`,
      }
    : undefined,
);

const rows = computed<RowViewModel[]>(() =>
  props.data.map((item) => {
    const stockValue = item[props.warehouse];
    const listedPlatforms = new Set(
      (props.listingStatuses[item.id] || []).filter((status) => status.listed).map((status) => status.platform),
    );

    return {
      item,
      dateDisplay: formatDateDisplay(item[FIELD_KEYS.b2bDate]),
      dayBadge: getDayBadge(item[FIELD_KEYS.b2bDate]),
      rowClass: getRowClass(item[FIELD_KEYS.b2bDate]),
      stockValue,
      genderClass: getGenderClass(item[FIELD_KEYS.gender]),
      priceDisplay: formatPrice(item[FIELD_KEYS.retailPrice]),
      listedPlatforms,
    };
  }),
);

function setPrimarySection(element: Element | ComponentPublicInstance | null) {
  primarySection.value = element as HTMLDivElement | null;
}

function stopScroll() {
  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

function getSectionHeight(): number {
  return primarySection.value?.offsetHeight || 0;
}

function clampPauseOffset(offset: number): number {
  if (!scrollViewport.value) return Math.max(0, offset);

  const maxScroll = Math.max(0, scrollViewport.value.scrollHeight - scrollViewport.value.clientHeight);
  return Math.max(0, Math.min(offset, maxScroll));
}

function applyPausePosition() {
  nextTick(() => {
    if (scrollViewport.value) {
      scrollViewport.value.scrollTop = clampPauseOffset(currentOffset);
    }
  });
}

function startScroll() {
  if (!scrollViewport.value || !primarySection.value || !shouldLoop.value) return;

  stopScroll();

  const viewport = scrollViewport.value;
  const primaryHeight = getSectionHeight();
  if (primaryHeight <= viewport.clientHeight) {
    viewport.scrollTop = 0;
    currentOffset = 0;
    renderedOffset.value = 0;
    return;
  }

  let lastTime = performance.now();
  currentOffset = Math.min(currentOffset, primaryHeight);
  renderedOffset.value = currentOffset;
  viewport.scrollTop = 0;

  const animate = (currentTime: number) => {
    if (!props.scrollState.isScrolling || !scrollViewport.value || !primarySection.value) {
      animationId = null;
      return;
    }

    const sectionHeight = getSectionHeight();
    if (sectionHeight <= scrollViewport.value.clientHeight) {
      scrollViewport.value.scrollTop = 0;
      currentOffset = 0;
      renderedOffset.value = 0;
      animationId = requestAnimationFrame(animate);
      return;
    }

    const deltaSeconds = (currentTime - lastTime) / 1000;
    lastTime = currentTime;
    currentOffset += scrollPixelsPerSecond.value * deltaSeconds;

    if (currentOffset >= sectionHeight) {
      currentOffset -= sectionHeight;
    }

    renderedOffset.value = currentOffset;
    animationId = requestAnimationFrame(animate);
  };

  animationId = requestAnimationFrame(animate);
}

function syncScrollMode() {
  if (props.scrollState.isScrolling) {
    nextTick(() => {
      if (scrollViewport.value) {
        currentOffset = scrollViewport.value.scrollTop || currentOffset;
        scrollViewport.value.scrollTop = 0;
      }
      renderedOffset.value = currentOffset;
      startScroll();
    });
    return;
  }

  stopScroll();
  const sectionHeight = getSectionHeight();
  if (sectionHeight > 0) {
    currentOffset = currentOffset % sectionHeight;
  }
  renderedOffset.value = 0;
  applyPausePosition();
}

watch(
  () => props.scrollState.isScrolling,
  () => {
    syncScrollMode();
  },
);

watch(
  () => props.scrollState.speed,
  () => {
    if (props.scrollState.isScrolling) {
      nextTick(() => startScroll());
    }
  },
);

watch(
  () => props.data,
  () => {
    currentOffset = props.scrollState.isScrolling ? 0 : scrollViewport.value?.scrollTop || currentOffset;
    renderedOffset.value = props.scrollState.isScrolling ? 0 : renderedOffset.value;
    if (props.scrollState.isScrolling) {
      nextTick(() => startScroll());
    } else {
      applyPausePosition();
    }
  },
);

function handleResize() {
  if (props.scrollState.isScrolling) {
    nextTick(() => startScroll());
  }
}

onMounted(() => {
  window.addEventListener('resize', handleResize);

  if (props.scrollState.isScrolling) {
    nextTick(() => startScroll());
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  stopScroll();
});

function formatDateDisplay(dateStr: string | null): string {
  if (!dateStr) return '-';

  const date = parseDate(dateStr);
  if (!date) return dateStr;

  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function getRowClass(dateStr: string | null): string {
  const days = getDaysFromToday(dateStr);

  if (days === 0) return 'row-emphasis-today';
  if (days >= -2 && days <= 2) return 'row-emphasis-near';
  return 'row-default';
}

function getDayBadge(dateStr: string | null): RowBadge {
  const days = getDaysFromToday(dateStr);

  if (days === 0) return { text: '今日', tone: 'today' };
  if (days === 1) return { text: '明日', tone: 'tomorrow' };
  if (days === -1) return { text: '昨日', tone: 'yesterday' };
  if (Number.isFinite(days) && days > 1) return { text: `+${days}天`, tone: 'offset' };
  if (Number.isFinite(days) && days < -1) return { text: `${days}天`, tone: 'offset' };

  return { text: '', tone: 'none' };
}

function getDayBadgeClass(tone: RowBadgeTone) {
  return {
    'badge-today': tone === 'today',
    'badge-tomorrow': tone === 'tomorrow',
    'badge-yesterday': tone === 'yesterday',
    'badge-offset': tone === 'offset',
  };
}

function getGenderClass(gender: string) {
  if (gender === '男') return 'gender-pill gender-male';
  if (gender === '女') return 'gender-pill gender-female';
  if (gender === '中' || gender === '童') return 'gender-pill gender-neutral';
  return 'gender-pill gender-default';
}

function formatPrice(price: number | null): string {
  if (price === null) return '-';
  return `¥${price.toFixed(0)}`;
}

function getStockClass(stockValue: number | null) {
  if ((stockValue || 0) > 10) return 'stock-high';
  if ((stockValue || 0) > 0) return 'stock-mid';
  return 'stock-empty';
}

function getPlatformClass(platform: Platform, active: boolean) {
  return ['platform-button', `platform-${platform.toLowerCase()}`, active ? 'is-active' : 'is-inactive'];
}
</script>

<template>
  <div class="data-display relative flex h-full min-h-0 flex-col" :class="theme === 'light' ? 'data-display-light' : 'data-display-dark'">
    <div v-if="rows.length > 0" class="flex min-h-0 flex-1 flex-col px-4 pb-5 pt-4">
      <div class="overflow-x-auto px-3 pb-3">
        <div class="table-shell min-w-[1480px] rounded-2xl border px-8 py-4">
          <div class="grid table-columns items-center gap-6 text-[12px] font-semibold uppercase tracking-[0.18em]">
            <div class="head-label">日期</div>
            <div class="head-label">款号</div>
            <div class="head-label">品名</div>
            <div class="head-label">大类</div>
            <div class="head-label">系列</div>
            <div class="head-label">性别</div>
            <div class="head-label text-left">吊牌价</div>
            <div class="head-label text-center">库存</div>
            <div class="head-label text-center">平台上架</div>
          </div>
        </div>
      </div>

      <div
        ref="scrollViewport"
        class="dashboard-scroll flex-1 overflow-x-auto px-3"
        :class="props.scrollState.isScrolling ? 'overflow-y-hidden' : 'overflow-y-auto'"
      >
        <div class="min-w-[1480px] pb-10">
          <div class="scroll-track" :class="{ 'is-animating': props.scrollState.isScrolling }" :style="trackStyle">
            <div
              v-for="sectionIndex in sectionCopies"
              :key="sectionIndex"
              :ref="sectionIndex === 0 ? setPrimarySection : undefined"
              class="space-y-4"
              :aria-hidden="sectionIndex === 1"
            >
              <article
                v-for="row in rows"
                :key="`${sectionIndex}-${row.item.id}`"
                class="row-card grid table-columns items-center gap-6 rounded-2xl border px-8 py-5 transition-all duration-200"
                :class="row.rowClass"
              >
                <div class="flex items-center gap-3">
                  <span class="date-text text-sm font-semibold">{{ row.dateDisplay }}</span>
                  <span
                    v-if="row.dayBadge.text"
                    class="badge-pill inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium"
                    :class="getDayBadgeClass(row.dayBadge.tone)"
                  >
                    {{ row.dayBadge.text }}
                  </span>
                </div>

                <div class="code-text text-sm font-semibold">{{ row.item[FIELD_KEYS.sapCode] || '-' }}</div>

                <div class="min-w-0">
                  <div class="name-text truncate text-[15px] font-medium" :title="row.item[FIELD_KEYS.productName] || ''">
                    {{ row.item[FIELD_KEYS.productName] || '-' }}
                  </div>
                  <div class="subtle-text mt-1 truncate text-xs" :title="row.item[FIELD_KEYS.colorDescription] || ''">
                    {{ row.item[FIELD_KEYS.colorDescription] || '无颜色描述' }}
                  </div>
                </div>

                <div class="body-text text-sm">{{ row.item[FIELD_KEYS.category] || '-' }}</div>

                <div>
                  <span class="series-pill inline-flex rounded-full px-3 py-1 text-xs font-medium">
                    {{ row.item[FIELD_KEYS.series] || '-' }}
                  </span>
                </div>

                <div>
                  <span :class="row.genderClass">
                    {{ row.item[FIELD_KEYS.gender] || '-' }}
                  </span>
                </div>

                <div class="price-text text-left text-base font-semibold">{{ row.priceDisplay }}</div>

                <div class="text-center">
                  <span class="text-base font-semibold" :class="getStockClass(row.stockValue)">
                    {{ row.stockValue ?? '-' }}
                  </span>
                </div>

                <div class="flex items-center justify-end gap-2">
                  <button
                    v-for="platform in PLATFORMS"
                    :key="platform"
                    class="flex h-11 min-w-[52px] items-center justify-center rounded-xl border text-xs font-bold tracking-[0.12em] transition-all hover:-translate-y-0.5"
                    :class="getPlatformClass(platform, row.listedPlatforms.has(platform))"
                    :title="`${PLATFORM_SHORTS[platform]} / ${platform}`"
                    @click.stop="emit('toggle-platform', row.item.id, platform)"
                  >
                    {{ PLATFORM_SHORTS[platform] }}
                  </button>
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="flex flex-1 items-center justify-center">
      <div class="empty-state py-20 text-center">
        <div class="empty-icon mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full">
          <svg class="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.5"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
        </div>
        <p class="empty-copy">暂无符合当前筛选条件的数据</p>
      </div>
    </div>

    <div v-if="props.scrollState.isScrolling" class="scroll-fade pointer-events-none absolute bottom-0 left-0 right-0 h-20"></div>

    <div
      v-if="!props.scrollState.isScrolling && rows.length > 0"
      class="pause-hint absolute bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full border px-4 py-2 text-xs shadow-xl backdrop-blur"
    >
      已暂停，可通过滚动条查看当前筛选结果的全部商品
    </div>
  </div>
</template>

<style scoped>
.data-display {
  --shell-bg: rgba(2, 6, 23, 0.26);
  --head-bg: rgba(2, 6, 23, 0.74);
  --head-border: rgba(30, 41, 59, 0.85);
  --head-text: rgb(100 116 139);
  --text-main: rgb(241 245 249);
  --text-body: rgb(203 213 225);
  --text-soft: rgb(100 116 139);
  --series-bg: rgba(37, 99, 235, 0.14);
  --series-text: rgb(147 197 253);
  --series-ring: rgba(37, 99, 235, 0.22);
  --empty-icon-bg: rgba(30, 41, 59, 0.55);
  --empty-copy: rgb(100 116 139);
  --pause-bg: rgba(2, 6, 23, 0.82);
  --pause-border: rgba(71, 85, 105, 0.55);
  --pause-text: rgb(148 163 184);
  --fade-bg: #0a0a0f;
  background: var(--shell-bg);
}

.data-display-light {
  --shell-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.48), rgba(241, 245, 249, 0.54));
  --head-bg: rgba(255, 255, 255, 0.9);
  --head-border: rgba(191, 219, 254, 0.95);
  --head-text: rgb(71 85 105);
  --text-main: rgb(15 23 42);
  --text-body: rgb(51 65 85);
  --text-soft: rgb(100 116 139);
  --series-bg: rgba(59, 130, 246, 0.12);
  --series-text: rgb(37 99 235);
  --series-ring: rgba(96, 165, 250, 0.26);
  --empty-icon-bg: rgba(226, 232, 240, 0.78);
  --empty-copy: rgb(100 116 139);
  --pause-bg: rgba(255, 255, 255, 0.88);
  --pause-border: rgba(191, 219, 254, 0.92);
  --pause-text: rgb(71 85 105);
  --fade-bg: #f8fbff;
}

.table-columns {
  grid-template-columns:
    132px
    132px
    minmax(320px, 1.9fr)
    128px
    128px
    96px
    112px
    112px
    minmax(340px, 1.3fr);
}

.table-shell {
  border-color: var(--head-border);
  background: var(--head-bg);
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.12);
}

.head-label {
  color: var(--head-text);
}

.row-card {
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.08);
}

.row-default {
  border-color: rgba(51, 65, 85, 0.3);
  background:
    linear-gradient(180deg, rgba(15, 23, 42, 0.92), rgba(15, 23, 42, 0.78)),
    radial-gradient(circle at top right, rgba(59, 130, 246, 0.08), transparent 38%);
}

.row-default:hover {
  border-color: rgba(71, 85, 105, 0.6);
  background:
    linear-gradient(180deg, rgba(15, 23, 42, 0.96), rgba(15, 23, 42, 0.86)),
    radial-gradient(circle at top right, rgba(59, 130, 246, 0.12), transparent 42%);
}

.row-emphasis-today {
  border-color: rgba(249, 115, 22, 0.42);
  background:
    linear-gradient(180deg, rgba(67, 20, 7, 0.9), rgba(30, 41, 59, 0.82)),
    radial-gradient(circle at top right, rgba(251, 146, 60, 0.16), transparent 40%);
}

.row-emphasis-near {
  border-color: rgba(6, 182, 212, 0.34);
  background:
    linear-gradient(180deg, rgba(8, 35, 49, 0.9), rgba(15, 23, 42, 0.82)),
    radial-gradient(circle at top right, rgba(34, 211, 238, 0.14), transparent 40%);
}

.data-display-light .row-default {
  border-color: rgba(191, 219, 254, 0.72);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.95), rgba(248, 250, 252, 0.94)),
    radial-gradient(circle at top right, rgba(96, 165, 250, 0.1), transparent 36%);
}

.data-display-light .row-default:hover {
  border-color: rgba(147, 197, 253, 0.92);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(241, 245, 249, 0.97)),
    radial-gradient(circle at top right, rgba(96, 165, 250, 0.14), transparent 42%);
}

.data-display-light .row-emphasis-today {
  border-color: rgba(251, 146, 60, 0.45);
  background:
    linear-gradient(180deg, rgba(255, 247, 237, 0.98), rgba(255, 255, 255, 0.95)),
    radial-gradient(circle at top right, rgba(251, 146, 60, 0.14), transparent 42%);
}

.data-display-light .row-emphasis-near {
  border-color: rgba(34, 211, 238, 0.4);
  background:
    linear-gradient(180deg, rgba(236, 254, 255, 0.98), rgba(255, 255, 255, 0.95)),
    radial-gradient(circle at top right, rgba(34, 211, 238, 0.12), transparent 42%);
}

.date-text,
.price-text,
.name-text {
  color: var(--text-main);
}

.code-text {
  color: rgb(56 189 248);
}

.body-text,
.empty-state,
.pause-hint {
  color: var(--text-body);
}

.subtle-text {
  color: var(--text-soft);
}

.series-pill {
  background: var(--series-bg);
  color: var(--series-text);
  box-shadow: inset 0 0 0 1px var(--series-ring);
}

.gender-pill {
  display: inline-flex;
  border-radius: 999px;
  padding: 0.25rem 0.625rem;
  font-size: 0.75rem;
  font-weight: 600;
}

.gender-male {
  background: rgba(59, 130, 246, 0.14);
  color: rgb(37 99 235);
}

.gender-female {
  background: rgba(236, 72, 153, 0.14);
  color: rgb(219 39 119);
}

.gender-neutral {
  background: rgba(168, 85, 247, 0.16);
  color: rgb(126 34 206);
}

.gender-default {
  background: rgba(100, 116, 139, 0.14);
  color: rgb(71 85 105);
}

.badge-pill {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.04);
}

.badge-today {
  background: rgba(249, 115, 22, 0.18);
  color: rgb(253 186 116);
}

.badge-tomorrow {
  background: rgba(34, 211, 238, 0.18);
  color: rgb(103 232 249);
}

.badge-yesterday {
  background: rgba(234, 179, 8, 0.18);
  color: rgb(253 224 71);
}

.badge-offset {
  background: rgba(100, 116, 139, 0.22);
  color: rgb(226 232 240);
}

.data-display-light .badge-today {
  color: rgb(194 65 12);
}

.data-display-light .badge-tomorrow {
  color: rgb(14 116 144);
}

.data-display-light .badge-yesterday {
  color: rgb(161 98 7);
}

.data-display-light .badge-offset {
  background: rgba(148, 163, 184, 0.16);
  color: rgb(71 85 105);
}

.stock-high {
  color: rgb(16 185 129);
}

.stock-mid {
  color: rgb(234 179 8);
}

.stock-empty {
  color: rgb(239 68 68);
}

.platform-button {
  transition: transform 0.18s ease, border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.platform-button.is-active {
  color: white;
}

.platform-button.is-inactive {
  background: rgba(255, 255, 255, 0.04);
}

.platform-shopee.is-active {
  border-color: rgb(249 115 22);
  background: rgb(249 115 22);
  box-shadow: 0 10px 20px rgba(249, 115, 22, 0.22);
}

.platform-shopee.is-inactive {
  border-color: rgba(249, 115, 22, 0.28);
  color: rgb(251 146 60);
}

.platform-lazada.is-active {
  border-color: rgb(59 130 246);
  background: rgb(59 130 246);
  box-shadow: 0 10px 20px rgba(59, 130, 246, 0.22);
}

.platform-lazada.is-inactive {
  border-color: rgba(59, 130, 246, 0.28);
  color: rgb(96 165 250);
}

.platform-tiktok.is-active {
  border-color: rgb(236 72 153);
  background: rgb(236 72 153);
  box-shadow: 0 10px 20px rgba(236, 72, 153, 0.22);
}

.platform-tiktok.is-inactive {
  border-color: rgba(236, 72, 153, 0.28);
  color: rgb(244 114 182);
}

.platform-shein.is-active {
  border-color: rgb(239 68 68);
  background: rgb(239 68 68);
  box-shadow: 0 10px 20px rgba(239, 68, 68, 0.22);
}

.platform-shein.is-inactive {
  border-color: rgba(239, 68, 68, 0.28);
  color: rgb(248 113 113);
}

.platform-mercado.is-active {
  border-color: rgb(16 185 129);
  background: rgb(16 185 129);
  box-shadow: 0 10px 20px rgba(16, 185, 129, 0.22);
}

.platform-mercado.is-inactive {
  border-color: rgba(16, 185, 129, 0.28);
  color: rgb(52 211 153);
}

.data-display-light .platform-button.is-inactive {
  background: rgba(255, 255, 255, 0.72);
}

.empty-icon {
  background: var(--empty-icon-bg);
  color: var(--text-soft);
}

.empty-copy {
  color: var(--empty-copy);
}

.scroll-fade {
  background: linear-gradient(to top, var(--fade-bg), transparent);
}

.pause-hint {
  border-color: var(--pause-border);
  background: var(--pause-bg);
  color: var(--pause-text);
}

.dashboard-scroll::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

.dashboard-scroll::-webkit-scrollbar-track {
  background: rgba(148, 163, 184, 0.12);
  border-radius: 999px;
}

.dashboard-scroll::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.55);
  border-radius: 999px;
}

.dashboard-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(100, 116, 139, 0.72);
}

.scroll-track.is-animating {
  will-change: transform;
  transform-origin: top left;
  backface-visibility: hidden;
}
</style>
