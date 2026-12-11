// Keeps saved ranges and trees in the player's account on lifesagambol.com.
// The browser database stays the working copy. Inside the GTO Solver page the
// solver signs in through the page and keeps the account copy in step. Opened
// in its own window it has no sign-in of its own: its saves reach the account
// the next time the solver runs inside the GTO Solver page (straight away when
// that page is open in another tab).

import { ref } from "vue";
import * as Db from "./db";
import {
  Snapshot,
  STORES,
  emptySnapshot,
  cleanRows,
  mergeSnapshot,
  sameSnapshot,
  sameRows,
} from "./sync-merge";

export type SyncState = "off" | "saving" | "account" | "retry" | "browser";

export const syncState = ref<SyncState>("off");

const API = "/api/solver/saves";
const OWNER_KEY = "lag_sv_owner";
const baseKey = (uid: string) => "lag_sv_base_" + uid;
const pendKey = (uid: string) => "lag_sv_pend_" + uid;

type Kept = { v: number; data: Snapshot };

const store = {
  read(k: string): unknown {
    try {
      const s = localStorage.getItem(k);
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  },
  write(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
  text(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setText(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
  remove(k: string) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

const asSnapshot = (x: unknown): Snapshot | null => {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  return {
    ranges: cleanRows(o.ranges),
    configurations: cleanRows(o.configurations),
  };
};

const readKept = (uid: string): Kept | null => {
  const x = store.read(baseKey(uid)) as { v?: unknown; data?: unknown } | null;
  const data = x ? asSnapshot(x.data) : null;
  return x && data ? { v: Number(x.v) || 0, data } : null;
};

type User = { uid: string; getIdToken: () => Promise<string> };

let user: User | null = null;
let busy = false;
let again = false;
let timer = 0;
let lastDone = 0;
let fails = 0;
const channels: Partial<Record<string, BroadcastChannel>> = {};

const readLocal = async (): Promise<Snapshot> => ({
  ranges: cleanRows(await Db.getRows("ranges")),
  configurations: cleanRows(await Db.getRows("configurations")),
});

const call = async (method: string, token: string, body?: unknown) => {
  const headers: Record<string, string> = { Authorization: "Bearer " + token };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const r = await fetch(API, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    credentials: "same-origin",
  });
  let j: Record<string, unknown> | null = null;
  try {
    j = await r.json();
  } catch {
    j = null;
  }
  return { status: r.status, j };
};

const reloadLists = (st: string) => {
  try {
    channels[st]?.postMessage({ type: "importJson", from: "sync" });
  } catch {
    /* ignore */
  }
};

// Hand this browser's copy over to another account, without the network.
// Everything the browser holds is first kept somewhere safe: an account's
// unsent changes in its own pending copy, and saves made before accounts held
// them in the pending copy of the account that signs in now. While the
// "switching" mark is set, what the browser database holds is kept elsewhere.
const takeOver = async (uid: string): Promise<boolean> => {
  const owner = store.text(OWNER_KEY);
  if (owner === uid) return true;
  const now = await readLocal();
  const kept = readKept(uid);
  const readPend = () =>
    asSnapshot(
      (store.read(pendKey(uid)) as { data?: unknown } | null)?.data
    );
  if (!owner) {
    if (!sameSnapshot(now, emptySnapshot())) {
      const start = readPend() || (kept ? kept.data : emptySnapshot());
      const kept2 = store.write(pendKey(uid), {
        data: mergeSnapshot(emptySnapshot(), start, now),
        at: Date.now(),
      });
      if (!kept2) return false;
    }
  } else if (owner.indexOf("switching:") !== 0) {
    const theirs = readKept(owner);
    if (theirs && sameSnapshot(theirs.data, now)) {
      store.remove(baseKey(owner));
    } else if (!sameSnapshot(now, emptySnapshot())) {
      if (!store.write(pendKey(owner), { data: now, at: Date.now() })) {
        return false;
      }
    }
  }
  store.setText(OWNER_KEY, "switching:" + uid);
  const target = readPend() || (kept ? kept.data : emptySnapshot());
  if (!sameSnapshot(target, now)) {
    if (!(await Db.replaceAllIfSame(now, target))) return false;
    for (const st of STORES) {
      if (!sameRows(target[st], now[st])) reloadLists(st);
    }
  }
  store.setText(OWNER_KEY, uid);
  return true;
};

// one pass: returns true when this browser and the account agree
const round = async (u: User): Promise<boolean> => {
  const uid = u.uid;
  if (!(await takeOver(uid))) return false;
  const token = await u.getIdToken();
  const now = await readLocal();
  const kept = readKept(uid);
  const base = kept ? kept.data : emptySnapshot();

  const got = await call("GET", token);
  if (got.status !== 200 || !got.j || !got.j.ok) {
    throw new Error("read " + got.status);
  }
  const remote: Snapshot = {
    ranges: cleanRows(got.j.ranges),
    configurations: cleanRows(got.j.configurations),
  };
  const v = Number(got.j.v) || 0;
  const merged = mergeSnapshot(base, now, remote);

  // this browser first, and only if nothing was saved in the meantime
  if (!sameSnapshot(merged, now)) {
    if (!(await Db.replaceAllIfSame(now, merged))) return false;
    for (const st of STORES) {
      if (!sameRows(merged[st], now[st])) reloadLists(st);
    }
  }
  store.remove(pendKey(uid));
  store.write(baseKey(uid), { v, data: remote });

  // then the account, unless someone else wrote first
  if (!sameSnapshot(merged, remote)) {
    const put = await call("PUT", token, {
      if: v,
      ranges: merged.ranges,
      configurations: merged.configurations,
    });
    if (put.status === 409) return false;
    if (put.status !== 200 || !put.j || !put.j.ok) {
      throw new Error("save " + put.status);
    }
    store.write(baseKey(uid), { v: Number(put.j.v) || v + 1, data: merged });
  }
  return true;
};

const withLock = async (fn: () => Promise<void>) => {
  const locks = (
    navigator as unknown as {
      locks?: { request: (n: string, f: () => Promise<void>) => Promise<void> };
    }
  ).locks;
  if (locks && typeof locks.request === "function") {
    await locks.request("lag-solver-sync", fn);
  } else {
    await fn();
  }
};

const run = async () => {
  const u = user;
  if (!u) return;
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  try {
    await withLock(async () => {
      for (let i = 0; i < 4; i++) {
        if (user !== u) return;
        if (await round(u)) return;
      }
      throw new Error("too many changes at once");
    });
    fails = 0;
    lastDone = Date.now();
    if (user === u) syncState.value = again ? "saving" : "account";
  } catch {
    fails++;
    if (user === u) {
      syncState.value = "retry";
      schedule(Math.min(300000, 15000 * 2 ** Math.min(fails - 1, 4)), false);
    }
  } finally {
    busy = false;
    if (again) {
      again = false;
      schedule(300, false);
    }
  }
};

const schedule = (ms: number, changed: boolean) => {
  if (!user) return;
  if (changed) syncState.value = "saving";
  window.clearTimeout(timer);
  timer = window.setTimeout(run, ms);
};

type SiteAuth = {
  onAuthStateChanged: (cb: (u: User | null) => void) => unknown;
};

const siteAuth = (): SiteAuth | null => {
  try {
    if (window.parent === window) return null;
    const fb = (
      window.parent as unknown as {
        firebase?: { apps?: unknown[]; auth?: () => SiteAuth };
      }
    ).firebase;
    if (!fb || typeof fb.auth !== "function" || !fb.apps || !fb.apps.length) {
      return null;
    }
    return fb.auth();
  } catch {
    return null;
  }
};

const storageWorks = () => {
  try {
    localStorage.setItem("lag_sv_check", "1");
    const ok = localStorage.getItem("lag_sv_check") === "1";
    localStorage.removeItem("lag_sv_check");
    return ok;
  } catch {
    return false;
  }
};

export const startSync = () => {
  const framed = window.parent !== window;
  // without browser storage the account copy cannot be kept in step safely
  if (!storageWorks()) return;

  // a solver window without a sign-in asks an open GTO Solver page to sync
  let nudge: BroadcastChannel | null = null;
  try {
    nudge = new BroadcastChannel("lag-solver-sync");
    nudge.onmessage = (e: MessageEvent) => {
      if (e.data && e.data.type === "nudge" && user) schedule(800, true);
    };
  } catch {
    nudge = null;
  }

  Db.onLocalChange(() => {
    if (user) {
      schedule(1500, true);
    } else {
      try {
        nudge?.postMessage({ type: "nudge" });
      } catch {
        /* ignore */
      }
    }
  });

  for (const st of STORES) {
    try {
      const ch = new BroadcastChannel(`item-picker-${st}`);
      ch.onmessage = (e: MessageEvent) => {
        if (e.data && e.data.from === "sync") return;
        if (user) schedule(1500, true);
      };
      channels[st] = ch;
    } catch {
      /* no BroadcastChannel: this tab still syncs its own saves */
    }
  }

  if (!framed) {
    syncState.value = "browser";
    return;
  }

  let attached = false;
  const attach = () => {
    if (attached) return true;
    const auth = siteAuth();
    if (!auth) return false;
    attached = true;
    auth.onAuthStateChanged((u) => {
      const next = u && u.uid ? u : null;
      if (next && user && next.uid === user.uid) {
        user = next;
        return;
      }
      user = next;
      window.clearTimeout(timer);
      if (user) {
        syncState.value = "saving";
        schedule(50, false);
      } else {
        syncState.value = "off";
      }
    });
    return true;
  };
  if (!attach()) {
    let n = 0;
    const t = window.setInterval(() => {
      if (attach() || ++n > 60) window.clearInterval(t);
    }, 500);
  }

  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      user &&
      Date.now() - lastDone > 15000
    ) {
      schedule(100, false);
    }
  });
  window.setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      user &&
      !busy &&
      Date.now() - lastDone > 110000
    ) {
      run();
    }
  }, 30000);
};
