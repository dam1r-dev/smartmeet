// Коллекция карточек событий на устройстве: localStorage["smartmeet:collection"]
export interface CollectionItem {
  code: string;
  slug: string;
  eventName: string;
  addedAt: string;
}

const KEY = "smartmeet:collection";

export function getCollection(): CollectionItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((x) => x && typeof x.code === "string") : [];
  } catch {
    return [];
  }
}

/** Добавляет карту (по коду, без дублей). true — если добавлена только что. */
export function addToCollection(item: { code: string; slug: string; eventName: string }): boolean {
  try {
    const code = item.code.toUpperCase();
    const list = getCollection();
    if (list.some((x) => x.code.toUpperCase() === code)) return false;
    list.unshift({ code, slug: item.slug, eventName: item.eventName, addedAt: new Date().toISOString() });
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function removeFromCollection(code: string) {
  try {
    const c = code.toUpperCase();
    localStorage.setItem(KEY, JSON.stringify(getCollection().filter((x) => x.code.toUpperCase() !== c)));
  } catch {}
}
