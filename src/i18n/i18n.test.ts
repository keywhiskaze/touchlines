import { describe, expect, test } from "bun:test";
import en from "./locales/en.json";
import tr from "./locales/tr.json";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function flatten(value: JsonValue, prefix = "", out = new Map<string, JsonValue>()) {
  if (Array.isArray(value)) {
    out.set(prefix, value);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      flatten(child as JsonValue, prefix ? `${prefix}.${key}` : key, out);
    }
  } else {
    out.set(prefix, value);
  }
  return out;
}

function placeholders(value: JsonValue): string[] {
  if (typeof value !== "string") return [];
  return [...value.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]!).sort();
}

describe("Turkish locale", () => {
  const english = flatten(en as unknown as JsonValue);
  const turkish = flatten(tr as unknown as JsonValue);

  test("contains every English locale key", () => {
    const missing = [...english.keys()].filter((key) => !turkish.has(key));
    expect(missing).toEqual([]);
  });

  test("preserves array and object shapes", () => {
    for (const [key, value] of english) {
      const translated = turkish.get(key);
      expect(Array.isArray(translated)).toBe(Array.isArray(value));
      if (value && typeof value === "object" && !Array.isArray(value)) {
        expect(translated && typeof translated === "object" && !Array.isArray(translated)).toBe(true);
      }
    }
  });

  test("preserves interpolation placeholders", () => {
    for (const [key, value] of english) {
      if (Array.isArray(value)) {
        const translated = turkish.get(key);
        expect(Array.isArray(translated)).toBe(true);
        if (Array.isArray(translated)) {
          expect(translated.length).toBe(value.length);
          value.forEach((item, index) => {
            expect(placeholders(translated[index] as JsonValue)).toEqual(placeholders(item as JsonValue));
          });
        }
      } else {
        expect(placeholders(turkish.get(key) as JsonValue)).toEqual(placeholders(value));
      }
    }
  });
});
