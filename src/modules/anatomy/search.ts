// Search over the key structures (info cards) and all ~2,500 named Z-Anatomy parts.
// Works from the part table alone, so parts of systems that are not loaded yet can be found too.
import { ANATOMY, type AnatomyEntry } from './anatomyData';
import type { PartsFile, SelectionScope } from './atlasModel';
import { SYSTEM_IDS, systemDef, type SystemId } from './systems';

export interface SearchResult {
  key: string;
  system: SystemId;
  /** Part to select. */
  name: string;
  scope: SelectionScope;
  title: string;
  subtitle: string;
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Higher is better; 0 = no match. */
function score(haystack: string, query: string): number {
  if (haystack.startsWith(query)) return 60 - Math.min(20, haystack.length / 4);
  const at = haystack.indexOf(query);
  if (at > 0 && haystack[at - 1] === ' ') return 40 - Math.min(20, haystack.length / 4);
  if (at > 0) return 20;
  const words = query.split(' ');
  if (words.length > 1 && words.every((w) => haystack.includes(w))) return 15;
  return 0;
}

const anchorCache = new Map<string, string | null>();

/** A part of this card's structure (the biggest one), to select and fly to. */
function anchorName(parts: PartsFile, entry: AnatomyEntry): string | null {
  const cached = anchorCache.get(entry.id);
  if (cached !== undefined) return cached;
  const table = parts.systems[entry.system];
  let best: string | null = null;
  let bestTris = -1;
  for (const row of table.pieces) {
    const name = table.names[row[0]];
    if (entry.tissue && parts.tissues[row[1]] !== entry.tissue) continue;
    if (!entry.match.test(name)) continue;
    if (row[3] > bestTris) {
      bestTris = row[3];
      best = name;
    }
  }
  anchorCache.set(entry.id, best);
  return best;
}

export function searchAtlas(parts: PartsFile, rawQuery: string, limit = 40): SearchResult[] {
  const query = normalize(rawQuery);
  if (query.length < 2) return [];
  const scored: Array<[number, SearchResult]> = [];

  for (const entry of ANATOMY) {
    const s = Math.max(score(normalize(entry.title), query), score(normalize(entry.keywords ?? ''), query) * 0.8);
    if (!s) continue;
    const name = anchorName(parts, entry);
    if (!name) continue;
    scored.push([s + 100, { key: `entry:${entry.id}`, system: entry.system, name, scope: 'entry', title: entry.title, subtitle: systemDef(entry.system).name }]);
  }

  for (const system of SYSTEM_IDS) {
    for (const name of parts.systems[system].names) {
      const s = score(normalize(name), query);
      if (!s) continue;
      scored.push([s, { key: `part:${system}:${name}`, system, name, scope: 'part', title: name, subtitle: systemDef(system).name }]);
    }
  }

  scored.sort((a, b) => b[0] - a[0] || a[1].title.localeCompare(b[1].title));
  return scored.slice(0, limit).map(([, result]) => result);
}
