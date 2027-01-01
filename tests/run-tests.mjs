import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate all test runs inside a disposable temp directory so live server/data/ is never mutated
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsmart-test-suite-'));
const env = {
  ...process.env,
  VSMART_USER_DATA_DIR: tmpDir,
  VSMART_EMBEDDED_SERVER: '1',
  NODE_ENV: 'test',
};

const tsxCli = path.resolve(import.meta.dirname, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs');
const testFiles = [
  'tests/vsmart.test.ts',
  'tests/security_and_improvements.test.ts',
];

const child = spawn(process.execPath, [tsxCli, '--test', ...testFiles], {
  cwd: path.resolve(import.meta.dirname, '..'),
  env,
  stdio: 'inherit',
});

child.on('close', (code) => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Ignore temp dir cleanup race
  }
  process.exit(code ?? 1);
});

child.on('error', (err) => {
  console.error('Failed to launch test runner:', err);
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup error
  }
  process.exit(1);
});
