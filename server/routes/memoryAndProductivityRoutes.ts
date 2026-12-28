import { randomUUID } from 'node:crypto';
import type express from 'express';
import { deleteMemory, listMemories, saveMemory, updateMemory } from '../services/memoryManager.ts';
import { readStore, writeStore } from '../services/store.ts';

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
}
