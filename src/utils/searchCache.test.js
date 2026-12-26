import cache from "./searchCache";

beforeEach(() => {
  vi.useFakeTimers();
  cache.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  cache.clear();
  vi.useRealTimers();
});

function seed(entries) {
  localStorage.setItem(cache.STORAGE_KEY, JSON.stringify({ cache: entries, timestamp: 0 }));
}

function storedEntries() {
  return JSON.parse(localStorage.getItem(cache.STORAGE_KEY)).cache;
}

test("loading fresh entries skips serialization and writes regardless of wrapper age", () => {
  seed({ album: { timestamp: Date.now() - 3600000, value: 1 } });
  const serialize = vi.spyOn(JSON, "stringify");
  const write = vi.spyOn(Storage.prototype, "setItem");
  cache.loadFromStorage();
  expect(serialize).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(cache.get("album")).toBe(1);
  expect(write).toHaveBeenCalledTimes(1);
});

test("loading persists expiry cleanup even when no entries remain", () => {
  seed({ old: { timestamp: Date.now() - 3600001, value: 1 } });
  cache.loadFromStorage();
  expect(storedEntries()).toEqual({});
});

test("loading persists capacity cleanup in LRU order", () => {
  const entries = {};
  for (let i = 0; i < 21; i++) {
    entries["album:" + i] = { timestamp: Date.now(), value: i };
  }
  seed(entries);
  cache.loadFromStorage();
  expect(Object.keys(storedEntries())).toEqual(Object.keys(entries).slice(1));
});

test("loading still normalizes an array to an object", () => {
  seed([]);
  cache.loadFromStorage();
  expect(storedEntries()).toEqual({});
});

test.each(["{", '{"cache":null}'])("invalid storage clears memory and warns for %s", (raw) => {
  cache.set("album", 1);
  localStorage.setItem(cache.STORAGE_KEY, raw);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  cache.loadFromStorage();
  expect(warn).toHaveBeenCalledOnce();
  expect(cache.get("album")).toBeNull();
  expect(localStorage.getItem(cache.STORAGE_KEY)).toBe(raw);
});
