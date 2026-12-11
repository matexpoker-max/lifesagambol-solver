<template>
  <div class="flex mt-1">
    <div class="shrink-0 ml-1">
      <table
        ref="grid"
        class="shadow-md select-none snug touch-manipulation"
        style="-webkit-touch-callout: none"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="dragEnd"
        @pointercancel="dragEnd"
        @pointerleave="dragEnd"
      >
        <tr v-for="row in 13" :key="row" class="h-9">
          <td
            v-for="col in 13"
            :key="col"
            class="relative w-[2.625rem] border border-black"
            :data-row="row"
            :data-col="col"
          >
            <div
              :class="
                'absolute w-full h-full left-0 top-0 ' +
                (row === col ? 'bg-neutral-700' : 'bg-neutral-800')
              "
            >
              <div
                class="absolute w-full h-full left-0 top-0 bg-bottom bg-no-repeat"
                :style="{
                  'background-image': `linear-gradient(${yellow500} 0% 100%)`,
                  'background-size': `100% ${cellValue(row, col)}%`,
                }"
              ></div>
            </div>
            <div
              :class="
                'absolute -top-px left-[0.1875rem] z-10 text-shadow ' +
                (cellValue(row, col) > 0 ? 'text-white' : 'text-neutral-500')
              "
            >
              {{ cellText(row, col) }}
            </div>
            <div
              class="absolute bottom-px right-1 z-10 text-sm text-shadow text-white"
            >
              {{
                cellValue(row, col) > 0 && cellValue(row, col) < 100
                  ? cellValue(row, col).toFixed(1)
                  : ""
              }}
            </div>
          </td>
        </tr>
      </table>

      <div class="mt-5">
        <div class="flex">
          <input
            v-model="rangeText"
            type="text"
            :class="
              'flex-grow mr-6 px-2 py-1 rounded-lg text-sm ' +
              (rangeTextError ? 'input-error' : '')
            "
            @focus="($event.target as HTMLInputElement).select()"
            @change="onRangeTextChange"
          />

          <button class="button-base button-blue" @click="clearRange">
            Clear
          </button>
        </div>

        <div v-if="rangeTextError" class="mt-1 text-red-500">
          Error: {{ rangeTextError }}
        </div>
      </div>

      <div class="flex mt-3.5 items-center">
        <div>
          Weight:
          <input
            v-model="weight"
            type="range"
            class="ml-3 w-40 align-middle"
            min="0"
            max="100"
            step="5"
            @change="onWeightChange"
          />
          <input
            v-model="weight"
            type="number"
            :class="
              'w-20 ml-4 px-2 py-1 rounded-lg text-sm text-center ' +
              (weight < 0 || weight > 100 ? 'input-error' : '')
            "
            min="0"
            max="100"
            step="5"
            @change="onWeightChange"
          />
          %
        </div>

        <span class="inline-block ml-auto">
          {{ numCombos.toFixed(1) }} combos ({{
            ((numCombos * 100) / ((52 * 51) / 2)).toFixed(1)
          }}%)
        </span>
      </div>
    </div>

    <div class="flex-grow max-w-[18rem] ml-6">
      <DbItemPicker
        store-name="ranges"
        :index="player"
        :value="rangeText"
        :allow-save="rangeText !== '' && rangeTextError === ''"
        @load-item="loadRange"
      />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, onBeforeUnmount, onMounted, ref } from "vue";
import { useConfigStore } from "../store";
import { ranks, rankPat } from "../utils";
import { RangeManager } from "../../pkg/range/range";

import DbItemPicker from "./DbItemPicker.vue";

const yellow500 = "#eab308";

const comboPat = `(?:(?:${rankPat}{2}[os]?)|(?:(?:${rankPat}[cdhs]){2}))`;
const weightPat = "(?:(?:[01](\\.\\d*)?)|(?:\\.\\d+))";
const trimRegex = /\s*([-:,])\s*/g;
const rangeRegex = new RegExp(
  `^(?<range>${comboPat}(?:\\+|(?:-${comboPat}))?)(?::(?<weight>${weightPat}))?$`
);

type DraggingMode = "none" | "enabling" | "disabling";

export default defineComponent({
  components: {
    DbItemPicker,
  },

  props: {
    player: {
      type: Number,
      required: true,
    },
  },

  setup(props) {
    const config = useConfigStore();

    const range = RangeManager.new();
    const rangeStore = config.range[props.player];
    const rangeStoreRaw = config.rangeRaw[props.player];
    const rangeText = ref("");
    const rangeTextError = ref("");
    const weight = ref(100);
    const numCombos = ref(0);

    let draggingMode: DraggingMode = "none";

    const cellText = (row: number, col: number) => {
      const r1 = 13 - Math.min(row, col);
      const r2 = 13 - Math.max(row, col);
      return ranks[r1] + ranks[r2] + ["s", "", "o"][Math.sign(row - col) + 1];
    };

    const cellIndex = (row: number, col: number) => {
      return 13 * (row - 1) + col - 1;
    };

    const cellValue = (row: number, col: number) => {
      return rangeStore[cellIndex(row, col)];
    };

    const onUpdate = () => {
      rangeStoreRaw.set(range.raw_data());
      rangeText.value = range.to_string();
      rangeTextError.value = "";
      numCombos.value = rangeStoreRaw.reduce((acc, cur) => acc + cur, 0);
    };

    const update = (row: number, col: number, weight: number) => {
      const idx = 13 * (row - 1) + col - 1;
      range.update(row, col, weight / 100);
      rangeStore[idx] = weight;
      onUpdate();
    };

    const onRangeTextChange = () => {
      const trimmed = rangeText.value.replace(trimRegex, "$1").trim();
      const ranges = trimmed.split(",");

      if (ranges[ranges.length - 1] === "") {
        ranges.pop();
      }

      for (const range of ranges) {
        if (!rangeRegex.test(range)) {
          rangeTextError.value = `Failed to parse range: ${
            range || "(empty string)"
          }`;
          return;
        }
      }

      const errorString = range.from_string(trimmed);

      if (errorString) {
        rangeTextError.value = errorString;
      } else {
        const weights = range.get_weights();
        for (let i = 0; i < 13 * 13; ++i) {
          rangeStore[i] = weights[i] * 100;
        }
        onUpdate();
      }
    };

    const dragStart = (row: number, col: number) => {
      const idx = 13 * (row - 1) + col - 1;

      if (rangeStore[idx] !== weight.value) {
        draggingMode = "enabling";
        update(row, col, weight.value);
      } else {
        draggingMode = "disabling";
        update(row, col, 0);
      }
    };

    // The cell under the pointer, so painting can follow any pointer.
    // A mouse or a pen paints as soon as it is pressed. A finger paints after
    // it has been held still for a moment; a quick swipe scrolls as usual, and
    // a tap fills or empties one hand.
    const HOLD_MS = 300;
    const SLOP = 10;
    let lastCell = -1;
    let lastX = 0;
    let lastY = 0;

    const dragEnd = () => {
      draggingMode = "none";
      lastCell = -1;
    };

    const mouseEnter = (row: number, col: number) => {
      if (draggingMode === "enabling") {
        update(row, col, weight.value);
      } else if (draggingMode === "disabling") {
        update(row, col, 0);
      }
    };

    const cellFromPoint = (x: number, y: number): [number, number] | null => {
      const el = document.elementFromPoint(x, y);
      const td = el ? el.closest("td[data-row]") : null;
      if (!(td instanceof HTMLElement)) return null;
      const row = Number(td.dataset.row);
      const col = Number(td.dataset.col);
      if (!(row >= 1 && row <= 13 && col >= 1 && col <= 13)) return null;
      return [row, col];
    };

    const visit = (x: number, y: number) => {
      const cell = cellFromPoint(x, y);
      if (!cell) return;
      const idx = cellIndex(cell[0], cell[1]);
      if (idx === lastCell) return;
      lastCell = idx;
      mouseEnter(cell[0], cell[1]);
    };

    const begin = (x: number, y: number) => {
      const cell = cellFromPoint(x, y);
      if (!cell) return false;
      lastCell = cellIndex(cell[0], cell[1]);
      lastX = x;
      lastY = y;
      dragStart(cell[0], cell[1]);
      return true;
    };

    // a quick slide can jump over cells between two moves: walk the line
    const walk = (x: number, y: number) => {
      const dx = x - lastX;
      const dy = y - lastY;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
      for (let i = 1; i <= steps; i++) {
        visit(lastX + (dx * i) / steps, lastY + (dy * i) / steps);
      }
      lastX = x;
      lastY = y;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (e.button !== 0) return;
      if (begin(e.clientX, e.clientY)) e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || draggingMode === "none") return;
      walk(e.clientX, e.clientY);
    };

    const grid = ref<HTMLTableElement | null>(null);
    let touchId: number | null = null;
    let holdTimer = 0;
    let painting = false;
    let startX = 0;
    let startY = 0;

    const findTouch = (list: TouchList) => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === touchId) return list[i];
      }
      return null;
    };

    const stopTouch = () => {
      window.clearTimeout(holdTimer);
      if (painting) dragEnd();
      touchId = null;
      painting = false;
      document.removeEventListener("scroll", onScroll, true);
    };

    // the page or a panel scrolled under the finger: it was a swipe
    const onScroll = () => {
      if (touchId !== null && !painting) stopTouch();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        stopTouch();
        return;
      }
      const t = e.touches[0];
      if ((t as Touch & { touchType?: string }).touchType === "stylus") return;
      if (!cellFromPoint(t.clientX, t.clientY)) return;
      stopTouch();
      touchId = t.identifier;
      startX = t.clientX;
      startY = t.clientY;
      document.addEventListener("scroll", onScroll, true);
      holdTimer = window.setTimeout(() => {
        if (touchId === null) return;
        painting = begin(startX, startY);
      }, HOLD_MS);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchId === null) return;
      const t = findTouch(e.changedTouches);
      if (!t) return;
      if (painting) {
        if (e.cancelable) e.preventDefault();
        walk(t.clientX, t.clientY);
      } else if (Math.hypot(t.clientX - startX, t.clientY - startY) > SLOP) {
        // a swipe: the page scrolls
        stopTouch();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchId === null) return;
      const t = findTouch(e.changedTouches);
      if (!t) return;
      window.clearTimeout(holdTimer);
      const still =
        Math.hypot(t.clientX - startX, t.clientY - startY) <= SLOP;
      if (painting) {
        dragEnd();
        if (e.cancelable) e.preventDefault();
      } else if (still && begin(startX, startY)) {
        // a tap fills or empties one hand
        dragEnd();
        if (e.cancelable) e.preventDefault();
      }
      touchId = null;
      painting = false;
      document.removeEventListener("scroll", onScroll, true);
    };

    onMounted(() => {
      const el = grid.value;
      if (!el) return;
      el.addEventListener("touchstart", onTouchStart, { passive: true });
      el.addEventListener("touchmove", onTouchMove, { passive: false });
      el.addEventListener("touchend", onTouchEnd, { passive: false });
      el.addEventListener("touchcancel", stopTouch);
    });

    onBeforeUnmount(() => {
      const el = grid.value;
      if (!el) return;
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", stopTouch);
      window.clearTimeout(holdTimer);
    });

    const onWeightChange = () => {
      weight.value = Math.round(Math.max(0, Math.min(100, weight.value)));
    };

    const clearRange = () => {
      range.clear();
      rangeStore.fill(0);
      rangeStoreRaw.fill(0);
      rangeText.value = "";
      rangeTextError.value = "";
      weight.value = 100;
      numCombos.value = 0;
    };

    const loadRange = (rangeStr: unknown) => {
      rangeText.value = String(rangeStr);
      onRangeTextChange();
    };

    return {
      yellow500,
      cellText,
      cellValue,
      rangeStore,
      rangeText,
      rangeTextError,
      weight,
      numCombos,
      onRangeTextChange,
      dragStart,
      dragEnd,
      mouseEnter,
      onPointerDown,
      onPointerMove,
      grid,
      onWeightChange,
      clearRange,
      loadRange,
    };
  },
});
</script>
