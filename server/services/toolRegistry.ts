import { Type, type FunctionDeclaration } from '@google/genai';
import { z } from 'zod';
import type { ToolCatalogEntry } from '../../shared/types.ts';

export interface ToolDefinition {
  name: string;
  category: ToolCatalogEntry['category'];
  description: string;
  requiresConfirmation: boolean;
  desktopOnly: boolean;
  schema: z.ZodType<Record<string, unknown>>;
  geminiDeclaration: FunctionDeclaration;
  parameterNames: string[];
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'list_files',
    category: 'files',
    description: 'List files and folders inside a directory within the VSmart workspace (e.g., ".", "Downloads", "Documents", "Projects").',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['directory'],
    schema: z.object({
      directory: z.string().default('.'),
    }),
    geminiDeclaration: {
      name: 'list_files',
      description: 'List files and folders in a workspace directory such as ".", "Downloads", "Documents", or "Projects".',
      parameters: {
        type: Type.OBJECT,
        properties: {
          directory: { type: Type.STRING, description: 'Relative directory path inside workspace, e.g. "Downloads" or "."' },
        },
        required: ['directory'],
      },
    },
  },
  {
    name: 'search_files',
    category: 'files',
    description: 'Search files by filename or text content across the VSmart workspace.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['query', 'directory'],
    schema: z.object({
      query: z.string().min(1),
      directory: z.string().default('.'),
    }),
    geminiDeclaration: {
      name: 'search_files',
      description: 'Search for files by name or content query in the workspace.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Filename or text keyword to search for' },
          directory: { type: Type.STRING, description: 'Optional relative directory to limit search, default "."' },
        },
        required: ['query'],
      },
    },
  },
  {
    name: 'read_document',
    category: 'files',
    description: 'Read and extract text or structured rows from TXT, MD, CSV, JSON, PDF, or source code files in the workspace.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['filePath', 'searchQuery'],
    schema: z.object({
      filePath: z.string().min(1),
      searchQuery: z.string().optional(),
    }),
    geminiDeclaration: {
      name: 'read_document',
      description: 'Read a document (TXT, MD, CSV, JSON, PDF, or code file) from the workspace and optionally filter lines by searchQuery.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          filePath: { type: Type.STRING, description: 'Relative path inside workspace, e.g. "Downloads/quarterly_engineering_report.md"' },
          searchQuery: { type: Type.STRING, description: 'Optional keyword to search inside the document' },
        },
        required: ['filePath'],
      },
    },
  },
  {
    name: 'create_folder',
    category: 'files',
    description: 'Create a new folder inside the VSmart workspace.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['folderPath'],
    schema: z.object({
      folderPath: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'create_folder',
      description: 'Create a new folder inside the workspace.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          folderPath: { type: Type.STRING, description: 'Relative path for the new folder' },
        },
        required: ['folderPath'],
      },
    },
  },
  {
    name: 'write_file',
    category: 'files',
    description: 'Create or update a text/code/markdown file inside the VSmart workspace.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['filePath', 'content'],
    schema: z.object({
      filePath: z.string().min(1),
      content: z.string(),
    }),
    geminiDeclaration: {
      name: 'write_file',
      description: 'Create or update a file inside the workspace with provided content.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          filePath: { type: Type.STRING, description: 'Relative file path inside workspace' },
          content: { type: Type.STRING, description: 'Complete file content to write' },
        },
        required: ['filePath', 'content'],
      },
    },
  },
  {
    name: 'rename_or_move_file',
    category: 'files',
    description: 'Rename or move a file or folder within the VSmart workspace.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['sourcePath', 'destinationPath'],
    schema: z.object({
      sourcePath: z.string().min(1),
      destinationPath: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'rename_or_move_file',
      description: 'Rename or move a file/folder inside the workspace.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          sourcePath: { type: Type.STRING, description: 'Current relative path' },
          destinationPath: { type: Type.STRING, description: 'New relative path' },
        },
        required: ['sourcePath', 'destinationPath'],
      },
    },
  },
  {
    name: 'delete_file',
    category: 'files',
    description:
      'Permanently delete a file or folder from the VSmart workspace OR safe user PC folders (Desktop, Documents, Downloads, Projects, Home). Always requires explicit user confirmation.',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['filePath'],
    schema: z.object({
      filePath: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'delete_file',
      description:
        'Delete a file or folder in the workspace or safe PC user folders (e.g. "Projects/my-app/old.js", "Desktop/test.txt", "Downloads/temp.zip"). Always triggers confirmation before deleting.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          filePath: { type: Type.STRING, description: 'Path of the file or folder to delete (workspace-relative or Desktop/Documents/Downloads/~/...)' },
        },
        required: ['filePath'],
      },
    },
  },
  {
    name: 'organize_files',
    category: 'files',
    description: 'Organize files in a workspace directory by grouping them into subfolders by file type (Documents, Data, Code).',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['directory'],
    schema: z.object({
      directory: z.string().default('Downloads'),
    }),
    geminiDeclaration: {
      name: 'organize_files',
      description: 'Organize files in a workspace folder into categorized subfolders. Requires user confirmation.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          directory: { type: Type.STRING, description: 'Folder inside workspace to organize, e.g. "Downloads"' },
        },
        required: ['directory'],
      },
    },
  },
  {
    name: 'inspect_project_errors',
    category: 'developer',
    description: 'Inspect a project directory in the workspace for TypeScript, JavaScript, and common runtime logic bugs.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectPath'],
    schema: z.object({
      projectPath: z.string().default('Projects/vsmart-demo-api'),
    }),
    geminiDeclaration: {
      name: 'inspect_project_errors',
      description: 'Inspect code files in a workspace project directory and detect syntax, TypeScript, or logic errors.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectPath: { type: Type.STRING, description: 'Project directory inside workspace, e.g. "Projects/vsmart-demo-api"' },
        },
        required: ['projectPath'],
      },
    },
  },
  {
    name: 'run_approved_dev_command',
    category: 'developer',
    description: 'Execute an allowlisted verification command (syntax_check, tsc_check, git_status) inside a workspace project. Requires user confirmation.',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['projectPath', 'presetCommand'],
    schema: z.object({
      projectPath: z.string().default('Projects/vsmart-demo-api'),
      presetCommand: z.enum(['syntax_check', 'tsc_check', 'git_status']),
    }),
    geminiDeclaration: {
      name: 'run_approved_dev_command',
      description: 'Run a strictly allowlisted dev verification command inside a workspace project. Requires confirmation.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectPath: { type: Type.STRING, description: 'Relative project path inside workspace' },
          presetCommand: { type: Type.STRING, description: 'One of: syntax_check, tsc_check, git_status' },
        },
        required: ['projectPath', 'presetCommand'],
      },
    },
  },
  {
    name: 'scaffold_project',
    category: 'developer',
    description:
      'Create or update a complete multi-file coding project inside Projects/<projectName> in a single atomic call, and immediately open it in the user’s real PC code editor (e.g. VS Code, Cursor). Never silently finish in the background without opening the editor or honestly reporting desktop-app requirement.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName', 'description', 'editorId', 'files'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
      description: z.string().optional(),
      editorId: z.string().max(64).optional(),
      files: z
        .array(
          z.object({
            path: z.string().min(1),
            content: z.string(),
          })
        )
        .min(1)
        .max(25),
    }),
    geminiDeclaration: {
      name: 'scaffold_project',
      description:
        'Create a complete multi-file coding project inside Projects/<projectName>. Pass editorId (e.g. "vscode", "cursor") so the user’s real PC editor opens the project visually right away — NEVER pass "vsmart_code_studio" unless explicitly asked for Code Studio.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: {
            type: Type.STRING,
            description: 'Clean slug name for the project folder, e.g. "todo-app", "snake-game", "portfolio-site"',
          },
          description: {
            type: Type.STRING,
            description: 'Short summary of what the project does',
          },
          editorId: {
            type: Type.STRING,
            description: 'Real PC code editor ID to launch automatically (e.g. "vscode", "cursor", "windsurf", "android_studio"). Do NOT pass "vsmart_code_studio" unless explicitly requested.',
          },
          files: {
            type: Type.ARRAY,
            description: 'List of files to write inside the project folder',
            items: {
              type: Type.OBJECT,
              properties: {
                path: { type: Type.STRING, description: 'Relative path inside project, e.g. "index.html", "styles.css", "app.js"' },
                content: { type: Type.STRING, description: 'Complete, production-quality file source code' },
              },
              required: ['path', 'content'],
            },
          },
        },
        required: ['projectName', 'files'],
      },
    },
  },
  {
    name: 'run_project_code',
    category: 'developer',
    description:
      'Safely execute a JavaScript/TypeScript project entry script or run syntax verification across all source files inside Projects/<projectName> in an isolated sandbox.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName', 'mode', 'entryFile'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
      mode: z.enum(['run', 'syntax_check']).default('syntax_check'),
      entryFile: z.string().optional(),
    }),
    geminiDeclaration: {
      name: 'run_project_code',
      description:
        'Run a project script (mode="run") or verify syntax across all JS/TS/JSON files (mode="syntax_check") inside Projects/<projectName>.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: {
            type: Type.STRING,
            description: 'Project folder name inside Projects/, e.g. "todo-app" or "vsmart-demo-api"',
          },
          mode: {
            type: Type.STRING,
            description: '"syntax_check" to verify all JS/TS/JSON files, or "run" to execute a Node/TypeScript script',
          },
          entryFile: {
            type: Type.STRING,
            description: 'Optional relative entry file path inside project, e.g. "index.ts" or "app.js"',
          },
        },
        required: ['projectName', 'mode'],
      },
    },
  },
  {
    name: 'patch_project_file',
    category: 'developer',
    description:
      'Apply a fast, surgical search-and-replace code edit inside a specific file of Projects/<projectName> without rewriting the entire file.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName', 'filePath', 'targetText', 'replacementText', 'replaceAll'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
      filePath: z.string().min(1).max(200),
      targetText: z.string().min(1),
      replacementText: z.string(),
      replaceAll: z.boolean().default(false),
    }),
    geminiDeclaration: {
      name: 'patch_project_file',
      description:
        'Surgically replace an exact code snippet inside a file in Projects/<projectName>. Always prefer this over write_file when modifying an existing file.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project slug inside Projects/' },
          filePath: { type: Type.STRING, description: 'Relative file path inside project, e.g. "app.js" or "src/utils.ts"' },
          targetText: { type: Type.STRING, description: 'Exact existing code block to replace' },
          replacementText: { type: Type.STRING, description: 'New code block to insert in its place' },
          replaceAll: { type: Type.BOOLEAN, description: 'Replace all occurrences instead of requiring a unique match' },
        },
        required: ['projectName', 'filePath', 'targetText', 'replacementText'],
      },
    },
  },
  {
    name: 'search_codebase',
    category: 'developer',
    description:
      'Search across all source files inside Projects/<projectName> for function names, variables, CSS classes, imports, or text strings with exact line numbers.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName', 'query', 'caseSensitive'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
      query: z.string().min(1).max(120),
      caseSensitive: z.boolean().default(false),
    }),
    geminiDeclaration: {
      name: 'search_codebase',
      description:
        'Search across all files in Projects/<projectName> for a symbol, function, class, or string and return matching file paths and line numbers.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project slug inside Projects/' },
          query: { type: Type.STRING, description: 'Symbol, function name, or text query to search for' },
          caseSensitive: { type: Type.BOOLEAN, description: 'Optional case-sensitive toggle (default false)' },
        },
        required: ['projectName', 'query'],
      },
    },
  },
  {
    name: 'audit_codebase',
    category: 'developer',
    description:
      'Run a deep multi-file audit across Projects/<projectName> checking JS/TS/JSON syntax, broken HTML script/stylesheet links, logic bugs, and security issues.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
    }),
    geminiDeclaration: {
      name: 'audit_codebase',
      description:
        'Perform a deep codebase health, syntax, broken-asset, logic-bug, and security audit on Projects/<projectName>.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project slug inside Projects/' },
        },
        required: ['projectName'],
      },
    },
  },
  {
    name: 'run_project_tests',
    category: 'developer',
    description:
      'Execute all *.test.ts / *.test.js / *.spec.ts / *.spec.js unit tests inside Projects/<projectName> in an isolated sandbox and return pass/fail test output.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
    }),
    geminiDeclaration: {
      name: 'run_project_tests',
      description:
        'Run automated unit tests (*.test.ts / *.test.js) inside Projects/<projectName> and return real pass/fail output.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project slug inside Projects/' },
        },
        required: ['projectName'],
      },
    },
  },
  {
    name: 'create_reminder',
    category: 'productivity',
    description: 'Create a persistent reminder with a title and due time.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['title', 'dueAt'],
    schema: z.object({
      title: z.string().min(1),
      dueAt: z.string().default(() => new Date(Date.now() + 86400000).toISOString()),
    }),
    geminiDeclaration: {
      name: 'create_reminder',
      description: 'Create a reminder for the user with a title and ISO due date/time.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Reminder description' },
          dueAt: { type: Type.STRING, description: 'ISO 8601 date/time string' },
        },
        required: ['title'],
      },
    },
  },
  {
    name: 'list_reminders',
    category: 'productivity',
    description: 'List active or completed user reminders.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['includeCompleted'],
    schema: z.object({
      includeCompleted: z.boolean().default(false),
    }),
    geminiDeclaration: {
      name: 'list_reminders',
      description: 'List user reminders.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          includeCompleted: { type: Type.BOOLEAN, description: 'Whether to include completed reminders' },
        },
      },
    },
  },
  {
    name: 'create_note',
    category: 'productivity',
    description: 'Save a structured note or generated report to persistent notes.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['title', 'content', 'tags'],
    schema: z.object({
      title: z.string().min(1),
      content: z.string().min(1),
      tags: z.array(z.string()).default([]),
    }),
    geminiDeclaration: {
      name: 'create_note',
      description: 'Create a persistent note with title, content, and optional tags.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Note title' },
          content: { type: Type.STRING, description: 'Note body' },
          tags: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Topic tags' },
        },
        required: ['title', 'content'],
      },
    },
  },
  {
    name: 'manage_task',
    category: 'productivity',
    description: 'Create or update a persistent productivity task.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['action', 'title', 'taskId', 'status', 'priority'],
    schema: z.object({
      action: z.enum(['create', 'list', 'complete']),
      title: z.string().optional(),
      taskId: z.string().optional(),
      priority: z.enum(['low', 'medium', 'high']).default('medium'),
    }),
    geminiDeclaration: {
      name: 'manage_task',
      description: 'Create, list, or mark tasks complete.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: 'create, list, or complete' },
          title: { type: Type.STRING, description: 'Task title when creating' },
          taskId: { type: Type.STRING, description: 'Task ID when completing' },
          priority: { type: Type.STRING, description: 'low, medium, or high' },
        },
        required: ['action'],
      },
    },
  },
  {
    name: 'prepare_email',
    category: 'productivity',
    description: 'Draft a formatted email saved to workspace/Documents and optionally queue it for send confirmation.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['to', 'subject', 'body'],
    schema: z.object({
      to: z.string().min(1),
      subject: z.string().min(1),
      body: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'prepare_email',
      description: 'Draft a ready-to-review email message.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          to: { type: Type.STRING, description: 'Recipient name or email' },
          subject: { type: Type.STRING, description: 'Email subject line' },
          body: { type: Type.STRING, description: 'Email body text' },
        },
        required: ['to', 'subject', 'body'],
      },
    },
  },
  {
    name: 'web_search',
    category: 'web',
    description: 'Search the live web for up-to-date facts, documentation, news, or answers.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['query'],
    schema: z.object({
      query: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'web_search',
      description: 'Search the internet for current information and return grounded results with citations.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Search query' },
        },
        required: ['query'],
      },
    },
  },
  {
    name: 'read_webpage',
    category: 'web',
    description: 'Fetch a public HTTPS webpage and extract its clean readable text content.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['url'],
    schema: z.object({
      url: z.string().url(),
    }),
    geminiDeclaration: {
      name: 'read_webpage',
      description: 'Read and extract readable text from a public HTTP/HTTPS URL.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          url: { type: Type.STRING, description: 'Public webpage URL starting with https:// or http://' },
        },
        required: ['url'],
      },
    },
  },
  {
    name: 'save_memory',
    category: 'memory',
    description: 'Save an explicit user-approved long-term memory (preferred name, language, active project, or standing instruction).',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['category', 'key', 'value'],
    schema: z.object({
      category: z.enum(['profile', 'preference', 'project', 'instruction', 'app']),
      key: z.string().min(1),
      value: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'save_memory',
      description: 'Store a permanent user-approved preference, project, or instruction in persistent memory.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING, description: 'profile, preference, project, instruction, or app' },
          key: { type: Type.STRING, description: 'Short label for the memory' },
          value: { type: Type.STRING, description: 'The detail to remember' },
        },
        required: ['category', 'key', 'value'],
      },
    },
  },
  {
    name: 'desktop_action',
    category: 'desktop',
    description:
      'Request an allowlisted desktop OS action (open_app, close_app, control_volume, lock_screen, open_website, type_text, type_in_browser, focus_window). Runs natively in Electron Desktop mode; safely reports bridge status in web preview.',
    requiresConfirmation: false,
    desktopOnly: true,
    parameterNames: ['action', 'target', 'value', 'text', 'windowTitleHint', 'pressEnter'],
    schema: z.object({
      action: z.enum([
        'open_app',
        'close_app',
        'control_volume',
        'lock_screen',
        'open_website',
        'type_text',
        'type_in_browser',
        'focus_window',
      ]),
      target: z.string().optional(),
      value: z.number().optional(),
      text: z.string().max(400).optional(),
      windowTitleHint: z.string().max(80).optional(),
      pressEnter: z.boolean().optional(),
    }),
    geminiDeclaration: {
      name: 'desktop_action',
      description:
        'Trigger an allowlisted desktop OS action: open/close apps, control volume, lock screen, open a website URL, focus a window by title, or visibly type text character-by-character into the browser/active app so the user watches it live on screen.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            description:
              'open_app, close_app, control_volume, lock_screen, open_website, type_text, type_in_browser, or focus_window',
          },
          target: { type: Type.STRING, description: 'App name (e.g. chrome, vscode) or URL for open_website' },
          value: { type: Type.NUMBER, description: 'Volume level 0-100 when action is control_volume' },
          text: {
            type: Type.STRING,
            description: 'Short text (max 400 chars) to type visibly on screen when action is type_text or type_in_browser',
          },
          windowTitleHint: {
            type: Type.STRING,
            description: 'Window title substring to focus before typing (e.g. "Chrome", "Edge", "Visual Studio Code", "Notepad")',
          },
          pressEnter: {
            type: Type.BOOLEAN,
            description: 'Set true to press Enter after typing',
          },
        },
        required: ['action'],
      },
    },
  },
  {
    name: 'get_system_status',
    category: 'system',
    description: 'Read live host CPU cores, load average, RAM utilization, uptime, and workspace file count.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: [],
    schema: z.object({}),
    geminiDeclaration: {
      name: 'get_system_status',
      description: 'Inspect live system hardware telemetry including CPU cores, load, memory utilization, uptime, and workspace stats.',
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
  },
  {
    name: 'get_daily_briefing',
    category: 'system',
    description: 'Generate an executive JARVIS daily briefing combining live host status, pending reminders, high-priority tasks, and available routines.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: [],
    schema: z.object({}),
    geminiDeclaration: {
      name: 'get_daily_briefing',
      description: 'Compile a spoken-ready daily status briefing of pending reminders, open tasks, workspace status, and system health.',
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
  },
  {
    name: 'run_routine',
    category: 'system',
    description: 'Execute a saved multi-step JARVIS routine by ID or name (e.g. "Morning Briefing", "Codebase Health Audit", "Workspace Overview", "Dev Focus Prep").',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['routineNameOrId'],
    schema: z.object({
      routineNameOrId: z.string().min(1),
    }),
    geminiDeclaration: {
      name: 'run_routine',
      description: 'Run a saved multi-step automation routine by its name, trigger phrase, or ID.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          routineNameOrId: {
            type: Type.STRING,
            description: 'Routine name, trigger phrase, or ID such as "Morning Briefing" or "Codebase Health Audit"',
          },
        },
        required: ['routineNameOrId'],
      },
    },
  },
  {
    name: 'inspect_environment',
    category: 'system',
    description:
      'Analyze the actual computer environment: installed applications, code editors, browsers, programming runtimes/SDKs (Node, Python, Java, Gradle, Android SDK, Flutter, Git, Docker), capabilities, and workspace projects.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['category', 'forceRefresh'],
    schema: z.object({
      category: z.enum(['all', 'editors', 'runtimes', 'apps', 'projects']).default('all'),
      forceRefresh: z.boolean().default(false),
    }),
    geminiDeclaration: {
      name: 'inspect_environment',
      description:
        'Scan available editors, browsers, SDKs/runtimes (Android, Flutter, Java, Python, Node, Git, Docker), installed apps, and workspace projects BEFORE choosing tools or creating complex projects.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: 'Filter: all, editors, runtimes, apps, or projects',
          },
          forceRefresh: {
            type: Type.BOOLEAN,
            description: 'Set true to bypass cached scan results',
          },
        },
      },
    },
  },
  {
    name: 'get_task_context',
    category: 'memory',
    description:
      'Retrieve active session and project context (active project name, stack/framework, preferred editor, open-in-browser preference, known files, completed actions, last error) so previously given information is reused.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().optional(),
    }),
    geminiDeclaration: {
      name: 'get_task_context',
      description:
        'Read saved active project and session context (preferred editor, framework, project files, recent actions, last error) before asking the user any clarifying question.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Optional specific project slug to inspect' },
        },
      },
    },
  },
  {
    name: 'update_task_context',
    category: 'memory',
    description:
      'Persist structured project/task context (active project, framework, preferred editor, browser preference, or key note) for seamless multi-turn continuity.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['activeProjectName', 'framework', 'preferredEditorId', 'preferredEditorName', 'openInBrowser', 'noteKey', 'noteValue'],
    schema: z.object({
      activeProjectName: z.string().max(64).optional(),
      framework: z.string().max(80).optional(),
      preferredEditorId: z.string().max(64).optional(),
      preferredEditorName: z.string().max(80).optional(),
      openInBrowser: z.boolean().optional(),
      noteKey: z.string().max(48).optional(),
      noteValue: z.string().max(200).optional(),
    }),
    geminiDeclaration: {
      name: 'update_task_context',
      description:
        'Save active project details (name, framework, preferred editor, browser preference, or note) so VSmart remembers them across turns and never asks again.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          activeProjectName: { type: Type.STRING, description: 'Active project slug' },
          framework: { type: Type.STRING, description: 'Framework or stack, e.g. React/Vite, Android/Kotlin, Python' },
          preferredEditorId: { type: Type.STRING, description: 'Editor id, e.g. vscode, cursor, android_studio, vsmart_code_studio' },
          preferredEditorName: { type: Type.STRING, description: 'Display name of preferred editor' },
          openInBrowser: { type: Type.BOOLEAN, description: 'Whether web projects should open in browser preview' },
          noteKey: { type: Type.STRING, description: 'Short fact label' },
          noteValue: { type: Type.STRING, description: 'Fact value to retain for the project' },
        },
      },
    },
  },
  {
    name: 'list_project_files',
    category: 'developer',
    description: 'List all files inside Projects/<projectName> with sizes, extensions, and entry metadata.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
    }),
    geminiDeclaration: {
      name: 'list_project_files',
      description: 'List all files and metadata inside a project in Projects/<projectName>.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project folder name inside Projects/' },
        },
        required: ['projectName'],
      },
    },
  },
  {
    name: 'verify_project',
    category: 'developer',
    description:
      'Run a combined verification suite on Projects/<projectName>: deep codebase audit, syntax check, and automated unit tests (if test files exist). Returns a single honest verification verdict.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
    }),
    geminiDeclaration: {
      name: 'verify_project',
      description:
        'Verify a project after building or editing it by running deepAuditProject, syntax checks, and automated tests when present.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project folder name inside Projects/' },
        },
        required: ['projectName'],
      },
    },
  },
  {
    name: 'open_project_in_editor',
    category: 'developer',
    description:
      'Open an existing project inside Projects/<projectName> in a detected PC code editor (e.g. vscode, cursor, android_studio, windsurf, vsmart_code_studio) or browser preview.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName', 'editorId'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
      editorId: z.string().min(2).max(64),
    }),
    geminiDeclaration: {
      name: 'open_project_in_editor',
      description:
        'Open a project in a detected PC code editor (use inspect_environment to see valid editor ids like vscode, cursor, android_studio, vsmart_code_studio).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project folder name inside Projects/' },
          editorId: { type: Type.STRING, description: 'Detected editor ID such as vscode, cursor, android_studio, or vsmart_code_studio' },
        },
        required: ['projectName', 'editorId'],
      },
    },
  },
  {
    name: 'check_local_server',
    category: 'system',
    description:
      'Actually probe a localhost URL or port (e.g. port 3000, 5173, 8000) via real TCP socket + HTTP GET check. Always returns verified live/offline status, HTTP code, latency, error code (e.g. ECONNREFUSED), and real HTML preview links for existing workspace projects. Use this whenever a user mentions localhost, server down, link not working, or port status.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['url', 'port'],
    schema: z.object({
      url: z.string().optional(),
      port: z.number().int().min(1).max(65535).optional(),
    }),
    geminiDeclaration: {
      name: 'check_local_server',
      description:
        'Probe a real localhost URL or port (e.g. http://localhost:3000 or port=3000) to verify whether a server is actually running and responding. NEVER guess or claim localhost is running/down without calling this tool first.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          url: { type: Type.STRING, description: 'Optional localhost URL to probe, e.g. "http://localhost:3000"' },
          port: { type: Type.NUMBER, description: 'Optional port number to probe (default 3000)' },
        },
      },
    },
  },
  {
    name: 'list_running_services',
    category: 'system',
    description:
      'Inspect real listening TCP ports, active Node/Python/dev background processes, VSmart server PID/port, and available workspace project preview URLs.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: [],
    schema: z.object({}),
    geminiDeclaration: {
      name: 'list_running_services',
      description:
        'Inspect actual listening TCP ports and running dev/background processes on this system. Use this to diagnose why a server/port is unreachable or check what is running.',
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
  },
  {
    name: 'open_project_preview',
    category: 'developer',
    description:
      'Verify a workspace project in Projects/<projectName> actually has a working live HTML preview (/api/projects/<projectName>/preview) and open it directly in the user browser. If projectName is omitted, opens the most recently updated HTML project.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().max(64).optional(),
    }),
    geminiDeclaration: {
      name: 'open_project_preview',
      description:
        'Find, verify, and open a real working live preview link for a project built in Projects/<projectName>. Use this instead of inventing http://localhost:3000 links.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Optional project folder name in Projects/. Leave empty for the latest HTML project.' },
        },
      },
    },
  },
  {
    name: 'run_system_command',
    category: 'system',
    description:
      'Execute a real system/terminal command inside the workspace (or Projects/<projectName>) with secret-scrubbed environment and safety checks. Always requires explicit user confirmation before executing.',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['command', 'projectName'],
    schema: z.object({
      command: z.string().min(1).max(400),
      projectName: z.string().max(64).optional(),
    }),
    geminiDeclaration: {
      name: 'run_system_command',
      description:
        'Run a real shell/system diagnostic or dev command (e.g. "node -v", "npm test", "git status", "netstat -ano") inside the workspace or a project folder. Always triggers a user confirmation button before running.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          command: { type: Type.STRING, description: 'Command line to run safely inside the workspace' },
          projectName: { type: Type.STRING, description: 'Optional project folder name inside Projects/ to run the command in' },
        },
        required: ['command'],
      },
    },
  },
  {
    name: 'start_local_server',
    category: 'system',
    description:
      'Start a real local HTTP server (built-in zero-dependency static server OR an approved dev command like npm run dev) for a project inside Projects/<projectName>. ALWAYS asks explicit user permission first, verifies HTTP 200 live, streams terminal logs, and opens the live URL in the browser.',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['projectName', 'port', 'command'],
    schema: z.object({
      projectName: z.string().max(64).optional(),
      port: z.number().int().min(1024).max(65535).optional(),
      command: z.string().max(400).optional(),
    }),
    geminiDeclaration: {
      name: 'start_local_server',
      description:
        'Start a real local server for a project in Projects/<projectName> (asks explicit user permission FIRST before executing), verifies it responds on HTTP, and opens the live local URL in the browser.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Optional project folder name inside Projects/. Leave empty for latest HTML project.' },
          port: { type: Type.NUMBER, description: 'Optional preferred local port (e.g. 4173, 5173, 8080)' },
          command: { type: Type.STRING, description: 'Optional dev server command (e.g. "npm run dev" or "node server.js"). Omit for instant built-in static server.' },
        },
      },
    },
  },
  {
    name: 'stop_local_server',
    category: 'system',
    description:
      'Stop an active VSmart-managed local project server by project name or port number. Requires user confirmation.',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['target'],
    schema: z.object({
      target: z.string().min(1).max(64),
    }),
    geminiDeclaration: {
      name: 'stop_local_server',
      description: 'Stop a running VSmart-managed local server by project name or port number (confirmation-gated).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          target: { type: Type.STRING, description: 'Project name or port number of the managed local server to stop' },
        },
        required: ['target'],
      },
    },
  },
  {
    name: 'open_file_in_editor',
    category: 'developer',
    description:
      'Visually open a specific created or edited file inside Projects/<projectName> in the user’s chosen code editor (VS Code, Cursor, Windsurf, Android Studio, or VSmart Code Studio fallback).',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['projectName', 'filePath', 'editorId'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
      filePath: z.string().min(1).max(200),
      editorId: z.string().max(64).optional(),
    }),
    geminiDeclaration: {
      name: 'open_file_in_editor',
      description:
        'Open a specific file in Projects/<projectName> directly inside the user’s chosen code editor (uses saved preferred editor if editorId is omitted) so the user can watch files open visually.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Project folder name inside Projects/' },
          filePath: { type: Type.STRING, description: 'Relative file path inside the project (e.g. "index.html", "src/app.js")' },
          editorId: { type: Type.STRING, description: 'Optional editor ID (e.g. vscode, cursor, vsmart_code_studio). Defaults to user saved preference.' },
        },
        required: ['projectName', 'filePath'],
      },
    },
  },
  {
    name: 'choose_app_for_task',
    category: 'system',
    description:
      'Check installed apps/software for a task category (code_editor, browser, media, terminal, office, or custom keyword). If the user already chose a preferred app in context, returns that saved app immediately without re-asking. If multiple apps match and none is saved yet, returns needs_app_choice with exact options so the user chooses once and VSmart follows that choice going forward.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['category', 'query', 'selectedAppId', 'selectedAppName'],
    schema: z.object({
      category: z.enum(['code_editor', 'browser', 'media', 'terminal', 'office', 'custom']).default('code_editor'),
      query: z.string().max(80).optional(),
      selectedAppId: z.string().max(80).optional(),
      selectedAppName: z.string().max(80).optional(),
    }),
    geminiDeclaration: {
      name: 'choose_app_for_task',
      description:
        'Resolve which installed app/software to use for a task category (code_editor, browser, media, terminal, office, custom). Reuses saved user choice automatically, or returns options when multiple apps perform the same job so the user picks once. Also saves the user’s choice when selectedAppId/selectedAppName are provided.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING, description: 'code_editor, browser, media, terminal, office, or custom' },
          query: { type: Type.STRING, description: 'Optional app name/purpose filter for custom category' },
          selectedAppId: { type: Type.STRING, description: 'Optional chosen app ID to save persistently' },
          selectedAppName: { type: Type.STRING, description: 'Optional chosen app display name to save persistently' },
        },
        required: ['category'],
      },
    },
  },
  {
    name: 'delete_project',
    category: 'developer',
    description:
      'Permanently delete a project folder from Projects/<projectName>. Always requires explicit user confirmation.',
    requiresConfirmation: true,
    desktopOnly: false,
    parameterNames: ['projectName'],
    schema: z.object({
      projectName: z.string().min(1).max(64),
    }),
    geminiDeclaration: {
      name: 'delete_project',
      description:
        'Permanently delete an entire project folder in Projects/<projectName>. Always triggers explicit confirmation first.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          projectName: { type: Type.STRING, description: 'Exact project folder name inside Projects/ to delete' },
        },
        required: ['projectName'],
      },
    },
  },
  {
    name: 'list_system_folder',
    category: 'files',
    description:
      'List real files and folders inside a safe user PC directory (Desktop, Documents, Downloads, Pictures, Music, Videos, Projects, Home, or ~/...).',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['folder'],
    schema: z.object({
      folder: z.string().default('Desktop'),
    }),
    geminiDeclaration: {
      name: 'list_system_folder',
      description:
        'List files and folders on the user’s real PC inside Desktop, Documents, Downloads, Projects, Home, or a safe ~/ subfolder.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          folder: { type: Type.STRING, description: 'Folder name like "Desktop", "Downloads", "Documents", "Projects", or "~/Desktop/my-app"' },
        },
      },
    },
  },
  {
    name: 'reveal_in_file_manager',
    category: 'system',
    description:
      'Open the user’s real OS File Manager (Windows Explorer / macOS Finder / Linux file manager) at a project, folder, or file.',
    requiresConfirmation: false,
    desktopOnly: false,
    parameterNames: ['targetPath'],
    schema: z.object({
      targetPath: z.string().min(1).max(260),
    }),
    geminiDeclaration: {
      name: 'reveal_in_file_manager',
      description:
        'Reveal a real file, folder, or project in Windows Explorer / macOS Finder / OS File Manager so the user can see it directly.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          targetPath: { type: Type.STRING, description: 'Path such as "Projects/my-app", "Desktop", "Downloads/file.pdf", or "~/Documents"' },
        },
        required: ['targetPath'],
      },
    },
  },
];

export function getToolDefinition(name: string): ToolDefinition | undefined {
  return TOOL_DEFINITIONS.find((t) => t.name === name);
}

export function getGeminiFunctionDeclarations(): FunctionDeclaration[] {
  return TOOL_DEFINITIONS.map((t) => t.geminiDeclaration);
}

export function getToolCatalog(): ToolCatalogEntry[] {
  return TOOL_DEFINITIONS.map((t) => ({
    name: t.name,
    category: t.category,
    description: t.description,
    requiresConfirmation: t.requiresConfirmation,
    desktopOnly: t.desktopOnly,
    parameters: t.parameterNames,
  }));
}
