// Merging saved ranges and trees between this browser and the player's account.

export type Row = {
  name0: string;
  name1: string;
  name2: string;
  name3: string;
  isGroup: 0 | 1;
  value?: unknown;
};

export type Snapshot = { ranges: Row[]; configurations: Row[] };

export const STORES = ["ranges", "configurations"] as const;

export const emptySnapshot = (): Snapshot => ({ ranges: [], configurations: [] });

// JSON with sorted keys, so equal values always give equal text
export const stable = (v: unknown): string => {
  if (v === null || typeof v !== "object") {
    const s = JSON.stringify(v);
    return s === undefined ? "null" : s;
  }
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  const o = v as Record<string, unknown>;
  return (
    "{" +
    Object.keys(o)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + stable(o[k]))
      .join(",") +
    "}"
  );
};

const nameList = (r: Row) => [r.name0, r.name1, r.name2, r.name3];

export const pathKey = (r: Row) => JSON.stringify(nameList(r));

const depthOf = (r: Row) => {
  const n = nameList(r);
  let d = 0;
  while (d < 4 && n[d] !== "") d++;
  return d;
};

// a row from the browser database or from the account, in one shape
export const cleanRow = (r: unknown): Row | null => {
  if (!r || typeof r !== "object") return null;
  const o = r as Record<string, unknown>;
  if (typeof o.name0 !== "string" || o.name0 === "") return null;
  const row: Row = {
    name0: o.name0,
    name1: typeof o.name1 === "string" ? o.name1 : "",
    name2: typeof o.name2 === "string" ? o.name2 : "",
    name3: typeof o.name3 === "string" ? o.name3 : "",
    isGroup: o.isGroup ? 1 : 0,
  };
  if (!row.isGroup) row.value = o.value;
  return row;
};

export const cleanRows = (rows: unknown): Row[] =>
  Array.isArray(rows)
    ? (rows.map(cleanRow).filter((r) => r !== null) as Row[])
    : [];

export const sameRows = (a: Row[], b: Row[]) => {
  if (a.length !== b.length) return false;
  const key = (r: Row) => pathKey(r) + "|" + r.isGroup + "|" + stable(r.value);
  const x = a.map(key).sort();
  const y = b.map(key).sort();
  return x.every((k, i) => k === y[i]);
};

export const sameSnapshot = (a: Snapshot, b: Snapshot) =>
  STORES.every((s) => sameRows(a[s], b[s]));

const same = (a: Row, b: Row) =>
  a.isGroup === b.isGroup &&
  (a.isGroup === 1 || stable(a.value) === stable(b.value));

const renamed = (r: Row, name: string): Row => {
  const n = nameList(r);
  n[depthOf(r) - 1] = name;
  const out: Row = {
    name0: n[0],
    name1: n[1],
    name2: n[2],
    name3: n[3],
    isGroup: r.isGroup,
  };
  if (!r.isGroup) out.value = r.value;
  return out;
};

const freeName = (r: Row, taken: Map<string, Row>) => {
  const base = nameList(r)[depthOf(r) - 1];
  let i = 2;
  let out = renamed(r, `${base} (${i})`);
  while (taken.has(pathKey(out))) {
    i++;
    out = renamed(r, `${base} (${i})`);
  }
  return out;
};

// base: what this browser and the account last agreed on
// local: what this browser holds now
// remote: what the account holds now
export const mergeStore = (base: Row[], local: Row[], remote: Row[]) => {
  const B = new Map(base.map((r) => [pathKey(r), r]));
  const L = new Map(local.map((r) => [pathKey(r), r]));
  const R = new Map(remote.map((r) => [pathKey(r), r]));
  const out = new Map<string, Row>();
  const keepAside: Row[] = [];
  const keys = new Set([...B.keys(), ...L.keys(), ...R.keys()]);

  for (const k of keys) {
    const b = B.get(k);
    const l = L.get(k);
    const r = R.get(k);
    if (l && r) {
      if (same(l, r)) out.set(k, r);
      else if (b && same(l, b)) out.set(k, r);
      else if (b && same(r, b)) out.set(k, l);
      else if (l.isGroup) {
        // a folder here and a saved item on the account: keep both
        out.set(k, l);
        keepAside.push(r);
      } else {
        // changed in both places: the account keeps the name, this
        // browser's version is kept next to it
        out.set(k, r);
        keepAside.push(l);
      }
    } else if (l) {
      // gone from the account but unchanged here: it was deleted elsewhere
      if (!(b && same(l, b))) out.set(k, l);
    } else if (r) {
      // gone from here but unchanged on the account: it was deleted here
      if (!(b && same(r, b))) out.set(k, r);
    }
  }

  for (const x of keepAside) {
    if (x.isGroup) continue;
    const y = freeName(x, out);
    out.set(pathKey(y), y);
  }

  // every folder that holds something must exist
  for (const r of [...out.values()]) {
    const n = nameList(r);
    const d = depthOf(r);
    for (let j = 1; j < d; j++) {
      const p = n.slice(0, j).concat(["", "", "", ""]).slice(0, 4);
      const g: Row = {
        name0: p[0],
        name1: p[1],
        name2: p[2],
        name3: p[3],
        isGroup: 1,
      };
      const k = pathKey(g);
      const cur = out.get(k);
      if (!cur) {
        out.set(k, g);
      } else if (!cur.isGroup) {
        out.delete(k);
        const moved = freeName(cur, out);
        out.set(pathKey(moved), moved);
        out.set(k, g);
      }
    }
  }

  return [...out.values()];
};

export const mergeSnapshot = (
  base: Snapshot,
  local: Snapshot,
  remote: Snapshot
): Snapshot => ({
  ranges: mergeStore(base.ranges, local.ranges, remote.ranges),
  configurations: mergeStore(
    base.configurations,
    local.configurations,
    remote.configurations
  ),
});
