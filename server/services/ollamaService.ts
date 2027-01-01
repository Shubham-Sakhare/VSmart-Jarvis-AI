import os from 'node:os';
import type { HardwareProfile, OllamaModelInfo } from '../../shared/types.ts';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 ** 2))} MB`;
}

export function getHardwareProfile(): HardwareProfile {
  const totalRamGb = Math.round((os.totalmem() / 1024 ** 3) * 10) / 10;
  const freeRamGb = Math.round((os.freemem() / 1024 ** 3) * 10) / 10;
  const cpus = os.cpus();

  const recommendedModels: HardwareProfile['recommendedModels'] = [];

  if (totalRamGb < 8) {
    recommendedModels.push(
      {
        name: 'qwen2.5:3b',
        reason: 'Low RAM footprint (~2.2 GB) with solid multilingual & tool-calling accuracy.',
        tier: 'light',
      },
      {
        name: 'llama3.2:3b',
        reason: 'Fast first-token latency on CPU or entry GPUs.',
        tier: 'light',
      }
    );
  } else if (totalRamGb <= 16) {
    recommendedModels.push(
      {
        name: 'llama3.1:8b',
        reason: 'Best balance of speed, tool calling, and English/Hinglish reasoning for 8–16 GB RAM.',
        tier: 'balanced',
      },
      {
        name: 'qwen2.5:7b',
        reason: 'Strong coding, Hindi/multilingual comprehension, and structured JSON reliability.',
        tier: 'balanced',
      },
      {
        name: 'llava:7b',
        reason: 'Recommended vision model when analyzing screen captures locally.',
        tier: 'light',
      }
    );
  } else {
    recommendedModels.push(
      {
        name: 'qwen2.5:14b',
        reason: 'High-accuracy multi-step planning, code debugging, and multilingual fluency for >16 GB RAM.',
        tier: 'performance',
      },
      {
        name: 'llama3.1:8b',
        reason: 'Ultra-fast voice assistant response option with sub-second first token on GPU.',
        tier: 'balanced',
      },
      {
        name: 'llama3.2-vision:11b',
        reason: 'High-resolution local screen understanding and OCR reasoning.',
        tier: 'performance',
      }
    );
  }

  return {
    platform: os.platform(),
    arch: os.arch(),
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    cpuCores: cpus.length,
    totalRamGb,
    freeRamGb,
    recommendedModels,
  };
}

export async function detectOllamaStatus(ollamaUrl: string): Promise<{
  reachable: boolean;
  models: OllamaModelInfo[];
  error?: string;
}> {
  const baseUrl = ollamaUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    if (!res.ok) {
      return {
        reachable: false,
        models: [],
        error: `Ollama responded with HTTP ${res.status}`,
      };
    }

    const payload = (await res.json()) as {
      models?: Array<{
        name: string;
        size?: number;
        details?: { parameter_size?: string; quantization_level?: string; family?: string };
      }>;
    };

    const models: OllamaModelInfo[] = (payload.models ?? []).map((m) => {
      const lower = m.name.toLowerCase();
      return {
        name: m.name,
        sizeBytes: m.size ?? 0,
        sizeFormatted: formatBytes(m.size ?? 0),
        parameterSize: m.details?.parameter_size,
        quantization: m.details?.quantization_level,
        supportsVision:
          lower.includes('vision') ||
          lower.includes('llava') ||
          lower.includes('minicpm-v') ||
          lower.includes('moondream'),
      };
    });

    return { reachable: true, models };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Connection failed';
    return {
      reachable: false,
      models: [],
      error: message.includes('abort')
        ? `Ollama connection timed out at ${baseUrl}`
        : `Ollama not reachable at ${baseUrl}. Ensure "ollama serve" is running locally.`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: string[];
}

export async function* streamOllamaChat(params: {
  ollamaUrl: string;
  model: string;
  messages: OllamaChatMessage[];
  signal?: AbortSignal;
}): AsyncGenerator<string, void, unknown> {
  const baseUrl = params.ollamaUrl.replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      model: params.model,
      stream: true,
      keep_alive: '10m',
      options: {
        temperature: 0.35,
        num_ctx: 8192,
      },
      messages: params.messages,
    }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama error (${res.status}): ${errText || 'Model unavailable or failed to stream'}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const chunk = JSON.parse(trimmed) as { message?: { content?: string }; error?: string };
        if (chunk.error) throw new Error(chunk.error);
        if (chunk.message?.content) {
          yield chunk.message.content;
        }
      } catch (e) {
        if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
          throw e;
        }
      }
    }
  }
}
