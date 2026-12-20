import { randomUUID } from 'node:crypto';
import type { MemoryItem } from '../../shared/types.ts';
import { readStore, writeStore } from './store.ts';

function normalizeKey(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function listMemories(category?: MemoryItem['category']): MemoryItem[] {
  const store = readStore();
  if (!category) return store.memories;
  return store.memories.filter((m) => m.category === category);
}

export function saveMemory(params: {
  category: MemoryItem['category'];
  key: string;
  value: string;
  approved?: boolean;
}): { item: MemoryItem; deduplicated: boolean } {
  const store = readStore();
  const normKey = normalizeKey(params.key);
  const normVal = params.value.trim().toLowerCase();
  const now = new Date().toISOString();

  // Deduplicate by normalized key or identical category+value
  const existingIndex = store.memories.findIndex(
    (m) =>
      normalizeKey(m.key) === normKey ||
      (m.category === params.category && m.value.trim().toLowerCase() === normVal)
  );

  if (existingIndex >= 0) {
    const updated: MemoryItem = {
      ...store.memories[existingIndex],
      key: params.key.trim(),
      value: params.value.trim(),
      category: params.category,
      approved: params.approved ?? true,
      updatedAt: now,
    };
    store.memories[existingIndex] = updated;
    writeStore(store);
    return { item: updated, deduplicated: true };
  }

  const created: MemoryItem = {
    id: `mem_${randomUUID().slice(0, 8)}`,
    category: params.category,
    key: params.key.trim(),
    value: params.value.trim(),
    approved: params.approved ?? true,
    createdAt: now,
    updatedAt: now,
  };
  store.memories.unshift(created);
  writeStore(store);
  return { item: created, deduplicated: false };
}

export function updateMemory(
  id: string,
  patch: Partial<Pick<MemoryItem, 'category' | 'key' | 'value' | 'approved'>>
): MemoryItem | null {
  const store = readStore();
  const idx = store.memories.findIndex((m) => m.id === id);
  if (idx < 0) return null;

  const updated: MemoryItem = {
    ...store.memories[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  store.memories[idx] = updated;
  writeStore(store);
  return updated;
}

export function deleteMemory(id: string): boolean {
  const store = readStore();
  const before = store.memories.length;
  store.memories = store.memories.filter((m) => m.id !== id);
  if (store.memories.length === before) return false;
  writeStore(store);
  return true;
}

export function buildMemoryContext(query?: string): string {
  const approved = listMemories().filter((m) => m.approved);
  if (approved.length === 0) return 'No persistent user memories stored yet.';

  const queryTerms = (query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);

  // Rank relevant memories first while always keeping profile/instruction memories
  const scored = approved.map((m) => {
    let score = m.category === 'profile' || m.category === 'instruction' ? 2 : 0;
    const text = `${m.key} ${m.value}`.toLowerCase();
    for (const term of queryTerms) {
      if (text.includes(term)) score += 3;
    }
    return { m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored
    .slice(0, 12)
    .map(({ m }) => `- [${m.category}] ${m.key}: ${m.value}`)
    .join('\n');
}
