import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';

const root = process.cwd();

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? null : process.argv[index + 1] || null;
}

const name = argValue('--name');
if (!name) {
  console.error('Usage: npm run zip-app -- --name "generated-app-folder-name"');
  process.exit(1);
}

const safeName = name
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9-]+/g, '-')
  .replace(/^-+|-+$/g, '');

const appDir = path.join(root, 'generated-apps', safeName);
const archiveDir = path.join(root, 'archives');
const archivePath = path.join(archiveDir, `${safeName}.zip`);
const downloadsPath = path.join(os.homedir(), 'Downloads', `${safeName}.zip`);

try {
  await fs.access(appDir);
} catch {
  console.error(`No generated app found at generated-apps/${safeName}`);
  process.exit(1);
}

await fs.mkdir(archiveDir, { recursive: true });
await fs.rm(archivePath, { force: true });

const zip = spawn('zip', ['-r', archivePath, safeName, '-x', '*/node_modules/*', '*/dist/*'], {
  cwd: path.join(root, 'generated-apps'),
  stdio: 'inherit'
});

zip.on('close', (code) => {
  if (code !== 0) {
    process.exit(code || 1);
  }
  fs.copyFile(archivePath, downloadsPath)
    .then(() => {
      console.log(`Created archives/${safeName}.zip`);
      console.log(`Copied to Downloads/${safeName}.zip`);
    })
    .catch((error) => {
      console.log(`Created archives/${safeName}.zip`);
      console.error(`Could not copy to Downloads: ${error.message}`);
      process.exit(1);
    });
});
