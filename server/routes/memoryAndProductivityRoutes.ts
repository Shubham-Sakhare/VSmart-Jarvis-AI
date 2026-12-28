import { randomUUID } from 'node:crypto';
import type express from 'express';
import { z } from 'zod';
import { deleteMemory, listMemories, saveMemory, updateMemory } from '../services/memoryManager.ts';
import { readStore, writeStore } from '../services/store.ts';

const backupImportSchema = z.object({
  version: z.number().int().min(1).max(10).default(1),
  mode: z.enum(['merge', 'replace']).default('merge'),
  data: z.object({
    memories: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
    reminders: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
    notes: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
    tasks: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
    routines: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    sessions: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
  }),
});

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): { merged: T[]; added: number } {
  const seen = new Set(existing.map((i) => i.id));
  const merged = [...existing];
  let added = 0;
  for (const item of incoming) {
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    added += 1;
  }
  return { merged, added };
}

export function registerMemoryAndProductivityRoutes(app: express.Express): void {
  // Persistent Memory CRUD
  app.get('/api/memories', (_req, res) => {
    res.json(listMemories());
  });

  app.post('/api/memories', (req, res) => {
    const { category = 'instruction', key, value } = req.body as {
      category?: 'profile' | 'preference' | 'project' | 'instruction' | 'app';
      key?: string;
      value?: string;
    };
    if (!key?.trim() || !value?.trim()) {
      res.status(400).json({ error: 'Both key and value are required.' });
      return;
    }
    const result = saveMemory({ category, key, value, approved: true });
    res.json(result);
  });

  app.patch('/api/memories/:id', (req, res) => {
    const updated = updateMemory(req.params.id, req.body);
    if (!updated) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/memories/:id', (req, res) => {
    const deleted = deleteMemory(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Productivity: Reminders, Notes, Tasks
  app.get('/api/productivity', (_req, res) => {
    const store = readStore();
    res.json({
      reminders: store.reminders,
      notes: store.notes,
      tasks: store.tasks,
    });
  });

  app.post('/api/reminders', (req, res) => {
    const { title, dueAt } = req.body as { title?: string; dueAt?: string };
    if (!title?.trim()) {
      res.status(400).json({ error: 'Reminder title is required.' });
      return;
    }
    const store = readStore();
    const item = {
      id: `rem_${randomUUID().slice(0, 8)}`,
      title: title.trim(),
      dueAt: dueAt || new Date(Date.now() + 86400000).toISOString(),
      completed: false,
      createdAt: new Date().toISOString(),
    };
    store.reminders.unshift(item);
    writeStore(store);
    res.json(item);
  });

  app.patch('/api/reminders/:id', (req, res) => {
    const store = readStore();
    const found = store.reminders.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    if (typeof req.body.completed === 'boolean') found.completed = req.body.completed;
    if (typeof req.body.title === 'string') found.title = req.body.title;
    writeStore(store);
    res.json(found);
  });

  app.delete('/api/reminders/:id', (req, res) => {
    const store = readStore();
    store.reminders = store.reminders.filter((r) => r.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const store = readStore();
    const found = store.tasks.find((t) => t.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (req.body.status) found.status = req.body.status;
    writeStore(store);
    res.json(found);
  });

  // 1-Click User Data Backup & Restore (excludes secrets, signing keys, and pending confirmations)
  app.get('/api/backup/export', (_req, res) => {
    const store = readStore();
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'vsmart-ai-desktop',
      data: {
        memories: store.memories,
        reminders: store.reminders,
        notes: store.notes,
        tasks: store.tasks,
        routines: store.routines,
        sessions: store.sessions,
      },
    };
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="vsmart-backup-${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });

  app.post('/api/backup/import', (req, res) => {
    const parsed = backupImportSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: 'Invalid backup file format. Expected a VSmart JSON backup export.',
      });
      return;
    }
    const store = readStore();
    const incoming = parsed.data.data;
    const mode = parsed.data.mode;
    const counts: Record<string, number> = {};

    const applyCollection = <T extends { id: string }>(
      key: 'memories' | 'reminders' | 'notes' | 'tasks' | 'routines' | 'sessions',
      list: unknown
    ) => {
      if (!Array.isArray(list)) return;
      const typed = list.filter((x): x is T => Boolean(x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string'));
      if (mode === 'replace') {
        (store[key] as unknown as T[]) = typed;
        counts[key] = typed.length;
      } else {
        const resMerge = mergeById(store[key] as unknown as T[], typed);
        (store[key] as unknown as T[]) = resMerge.merged;
        counts[key] = resMerge.added;
      }
    };

    applyCollection('memories', incoming.memories);
    applyCollection('reminders', incoming.reminders);
    applyCollection('notes', incoming.notes);
    applyCollection('tasks', incoming.tasks);
    applyCollection('routines', incoming.routines);
    applyCollection('sessions', incoming.sessions);

    writeStore(store);
    res.json({ ok: true, mode, counts });
  });
}
