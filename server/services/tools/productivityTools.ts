import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { saveMemory } from '../memoryManager.ts';
import { readStore, resolveSandboxPath, writeStore } from '../store.ts';
import { failResult, okResult, type ToolHandler } from './types.ts';

export const productivityToolHandlers: Record<string, ToolHandler> = {
  create_reminder: ({ toolName, args, startedAt }) => {
    const store = readStore();
    const item = {
      id: `rem_${randomUUID().slice(0, 8)}`,
      title: String(args.title).trim(),
      dueAt: String(args.dueAt),
      completed: false,
      createdAt: new Date().toISOString(),
    };
    store.reminders.unshift(item);
    writeStore(store);
    return okResult(toolName, `Created reminder: "${item.title}".`, { reminder: item }, startedAt);
  },

  list_reminders: ({ toolName, args, startedAt }) => {
    const store = readStore();
    const includeCompleted = Boolean(args.includeCompleted);
    const reminders = includeCompleted ? store.reminders : store.reminders.filter((r) => !r.completed);
    return okResult(toolName, `Retrieved ${reminders.length} reminder(s).`, { reminders }, startedAt);
  },

  create_note: ({ toolName, args, startedAt }) => {
    const store = readStore();
    const now = new Date().toISOString();
    const note = {
      id: `note_${randomUUID().slice(0, 8)}`,
      title: String(args.title).trim(),
      content: String(args.content),
      tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
      createdAt: now,
      updatedAt: now,
    };
    store.notes.unshift(note);
    writeStore(store);
    return okResult(toolName, `Saved note "${note.title}".`, { note }, startedAt);
  },

  manage_task: ({ toolName, args, startedAt }) => {
    const store = readStore();
    const action = String(args.action);
    if (action === 'list') {
      return okResult(toolName, `Listed ${store.tasks.length} task(s).`, { tasks: store.tasks }, startedAt);
    }
    if (action === 'create') {
      if (!args.title) return failResult(toolName, 'Task title is required when creating a task.', startedAt);
      const task = {
        id: `task_${randomUUID().slice(0, 8)}`,
        title: String(args.title).trim(),
        status: 'todo' as const,
        priority: (args.priority as 'low' | 'medium' | 'high') ?? 'medium',
        createdAt: new Date().toISOString(),
      };
      store.tasks.unshift(task);
      writeStore(store);
      return okResult(toolName, `Added task "${task.title}".`, { task }, startedAt);
    }
    if (action === 'complete') {
      const found = store.tasks.find(
        (t) =>
          t.id === args.taskId ||
          t.title.toLowerCase().includes(String(args.title ?? '').toLowerCase())
      );
      if (!found) return failResult(toolName, 'Matching task not found.', startedAt);
      found.status = 'done';
      writeStore(store);
      return okResult(toolName, `Marked task "${found.title}" as done.`, { task: found }, startedAt);
    }
    return failResult(toolName, `Unknown task action: ${action}`, startedAt);
  },

  prepare_email: ({ toolName, args, startedAt }) => {
    const slug = String(args.subject)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32);
    const draftPath = `Documents/email_draft_${slug || 'message'}.txt`;
    const resolved = resolveSandboxPath(draftPath);
    if (!resolved.ok) return failResult(toolName, resolved.error, startedAt);
    const content = `To: ${String(args.to)}\nSubject: ${String(args.subject)}\nStatus: Draft Ready for Review\n\n${String(args.body)}\n`;
    fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
    fs.writeFileSync(resolved.absPath, content, 'utf8');
    return okResult(
      toolName,
      `Prepared email draft to ${String(args.to)} and saved to "${resolved.relPath}".`,
      { draftPath: resolved.relPath, to: args.to, subject: args.subject, body: args.body },
      startedAt
    );
  },

  save_memory: ({ toolName, args, startedAt }) => {
    const { item, deduplicated } = saveMemory({
      category: args.category as 'profile' | 'preference' | 'project' | 'instruction' | 'app',
      key: String(args.key),
      value: String(args.value),
      approved: true,
    });
    return okResult(
      toolName,
      deduplicated
        ? `Updated existing memory "${item.key}".`
        : `Saved permanent memory "${item.key}".`,
      { memory: item, deduplicated },
      startedAt
    );
  },
};
