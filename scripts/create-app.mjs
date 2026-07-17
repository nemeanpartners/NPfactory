import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const modulePath = path.join(root, 'data', 'modules.json');
const baseFilesPath = path.join(root, 'data', 'baseFiles.json');
const modules = JSON.parse(await fs.readFile(modulePath, 'utf8'));
const baseFiles = JSON.parse(await fs.readFile(baseFilesPath, 'utf8'));

const sourceRoots = {
  'admin-modules': path.join(root, 'source-zips', 'admin-modules'),
  'repairsync-sms': path.join(root, 'source-zips', 'repairsync-sms'),
  clickdin: path.join(root, 'source-zips', 'clickdin')
};

const usage = `Usage:
  npm run create-app -- --name "client-admin" --modules core-admin-shell,crm-customers,messaging-sms

Options:
  --name       Folder name for generated-apps/<name>
  --modules    Comma-separated module ids. Run with --list to see ids.
  --display-name  Human-facing app name shown inside the generated app
  --description   Human-facing app description shown inside the generated app
  --client-name   Client/company name for rollout registration
  --theme         Selected theme label
  --list       Print available modules
  --force      Replace an existing generated folder
`;

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? null : process.argv[index + 1] || null;
}

if (process.argv.includes('--list')) {
  for (const mod of modules) {
    console.log(`${mod.id.padEnd(20)} ${mod.sourceApp.padEnd(15)} ${mod.name}`);
  }
  process.exit(0);
}

const name = argValue('--name');
const displayNameArg = argValue('--display-name');
const descriptionArg = argValue('--description');
const clientNameArg = argValue('--client-name');
const themeArg = argValue('--theme');
const moduleIds = (argValue('--modules') || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const force = process.argv.includes('--force');

if (!name || moduleIds.length === 0) {
  console.error(usage);
  process.exit(1);
}

const safeName = name
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9-]+/g, '-')
  .replace(/^-+|-+$/g, '');

if (!safeName) {
  console.error('The app name must include at least one letter or number.');
  process.exit(1);
}

const selectedModules = moduleIds.map((id) => {
  const found = modules.find((mod) => mod.id === id);
  if (!found) {
    throw new Error(`Unknown module id: ${id}`);
  }
  return found;
});

const outDir = path.join(root, 'generated-apps', safeName);
const displayName = displayNameArg || name;
const appDescription = descriptionArg || 'A generated Nemean Partners modular app.';
const clientName = clientNameArg || displayName;
const themeName = themeArg || 'Studio';

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function copyPath(from, to) {
  if (!(await exists(from))) {
    console.warn(`Skipping missing source: ${path.relative(root, from)}`);
    return;
  }

  const stat = await fs.stat(from);
  if (stat.isDirectory()) {
    await fs.mkdir(to, { recursive: true });
    const entries = await fs.readdir(from);
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.git' || entry === 'dist') continue;
      await copyPath(path.join(from, entry), path.join(to, entry));
    }
    return;
  }

  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(from, to);
}

async function copyFromSource(sourceApp, relativePath, targetRelativePath = relativePath) {
  const sourceRoot = sourceRoots[sourceApp];
  if (!sourceRoot) throw new Error(`No source root configured for ${sourceApp}`);
  await copyPath(path.join(sourceRoot, relativePath), path.join(outDir, targetRelativePath));
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function mergeSourcePackageDependencies() {
  const packagePath = path.join(outDir, 'package.json');
  if (!(await exists(packagePath))) return;

  const generatedPackage = await readJson(packagePath);
  generatedPackage.name = safeName;
  generatedPackage.dependencies = generatedPackage.dependencies || {};
  generatedPackage.devDependencies = generatedPackage.devDependencies || {};

  const sourceApps = [...new Set(selectedModules.map((mod) => mod.sourceApp))];
  for (const sourceApp of sourceApps) {
    const sourcePackagePath = path.join(sourceRoots[sourceApp], 'package.json');
    if (!(await exists(sourcePackagePath))) continue;
    const sourcePackage = await readJson(sourcePackagePath);

    for (const [dependency, version] of Object.entries(sourcePackage.dependencies || {})) {
      generatedPackage.dependencies[dependency] = generatedPackage.dependencies[dependency] || version;
    }

    for (const [dependency, version] of Object.entries(sourcePackage.devDependencies || {})) {
      generatedPackage.devDependencies[dependency] = generatedPackage.devDependencies[dependency] || version;
    }
  }

  await fs.writeFile(packagePath, `${JSON.stringify(generatedPackage, null, 2)}\n`);
}

async function replaceInFile(relativePath, replacements) {
  const filePath = path.join(outDir, relativePath);
  if (!(await exists(filePath))) return;
  let value = await fs.readFile(filePath, 'utf8');
  for (const [from, to] of replacements) {
    value = value.split(from).join(to);
  }
  await fs.writeFile(filePath, value);
}

async function writeGeneratedAppConfig() {
  await fs.writeFile(
    path.join(outDir, 'src', 'nemean-generated-config.ts'),
    `export const NEMEAN_GENERATED_APP = ${JSON.stringify(
      {
        appName: displayName,
        clientName,
        description: appDescription,
        themeName,
        launchPath: '/'
      },
      null,
      2
    )} as const;\n`
  );
}

async function applyGeneratedBranding() {
  await writeGeneratedAppConfig();

  await replaceInFile('index.html', [
    ['<title>My Google AI Studio App</title>', `<title>${displayName}</title>`]
  ]);

  await replaceInFile('src/App.tsx', [
    ["import { AdminModulesDashboard } from './components/AdminModulesDashboard';", "import { AdminModulesDashboard } from './components/AdminModulesDashboard';\nimport { NEMEAN_GENERATED_APP } from './nemean-generated-config';"],
    ['ADMINISTRATOR HUB', 'GENERATED APP'],
    ['Admin Modules', '{NEMEAN_GENERATED_APP.appName}'],
    ['Food App Store Rollout Engine & Enterprise Token Provisioner.', '{NEMEAN_GENERATED_APP.description}'],
    ["{whiteLabel.appName || 'Cafe Express'}", '{whiteLabel.appName || NEMEAN_GENERATED_APP.appName}'],
    ["navigate('/customer');", 'navigate(NEMEAN_GENERATED_APP.launchPath);']
  ]);

  await replaceInFile('src/constants.ts', [
    ["appName: 'Cafe Express'", `appName: ${JSON.stringify(displayName)}`]
  ]);

  await replaceInFile('src/components/AdminModulesDashboard.tsx', [
    ['Admin Modules Hub', `${displayName} Hub`],
    ['Admin Modules Portal', `${displayName} Portal`],
    ['Admin Modules', displayName],
    ['Cafe Express compiler', `${displayName} compiler`],
    ['Cafe Express Engine', `${displayName} Engine`]
  ]);

  await replaceInFile('src/portals/AdminPortal.tsx', [
    ['Cafe Express', displayName],
    ['Admin Modules', displayName]
  ]);

  await replaceInFile('src/portals/PortalSwitcher.tsx', [
    ['Cafe Express', displayName]
  ]);

  await replaceInFile('src/portals/CustomerPortal.tsx', [
    ['Cafe Express', displayName]
  ]);
}

if ((await exists(outDir)) && !force) {
  console.error(`generated-apps/${safeName} already exists. Re-run with --force to replace it.`);
  process.exit(1);
}

if (force) {
  await fs.rm(outDir, { recursive: true, force: true });
}

await fs.mkdir(outDir, { recursive: true });

const primary = selectedModules[0];
const hasRepairModule = selectedModules.some((mod) => mod.sourceApp === 'repairsync-sms');

for (const file of baseFiles.files) {
  await copyFromSource(primary.sourceApp, file);
}

await copyFromSource(primary.sourceApp, 'firebase-applet-config.json');

if (hasRepairModule && primary.sourceApp !== 'repairsync-sms') {
  for (const file of baseFiles.repairBase) {
    await copyFromSource('repairsync-sms', file);
  }
}

for (const mod of selectedModules) {
  for (const file of mod.files || []) {
    await copyFromSource(mod.sourceApp, file);
  }

  for (const file of mod.serverFiles || []) {
    await copyFromSource(mod.sourceApp, file);
  }

  for (const file of mod.firebase || []) {
    const target = file.includes('.rules')
      ? path.join('firebase', mod.sourceApp, file)
      : path.join('firebase', mod.sourceApp, file);
    await copyFromSource(mod.sourceApp, file, target);
  }
}

await mergeSourcePackageDependencies();
await applyGeneratedBranding();

const dependencySet = new Set(selectedModules.flatMap((mod) => mod.dependencies || []));
const manifest = {
  appName: safeName,
  displayName,
  description: appDescription,
  clientName,
  themeName,
  launchPath: '/',
  createdAt: new Date().toISOString(),
  selectedModules: selectedModules.map((mod) => ({
    id: mod.id,
    name: mod.name,
    sourceApp: mod.sourceApp,
    category: mod.category,
    notes: mod.notes
  })),
  requiredDependencies: [...dependencySet].sort(),
  nextSteps: [
    'Review copied imports because modules came from separate apps and may need path reconciliation.',
    'Copy required env vars from .env.example and the module notes.',
    'Merge Firebase rules from firebase/<source-app>/ into a single production ruleset.',
    'Run npm install, npm run lint, and npm run build inside this folder.',
    'Deploy with Firebase Hosting or Cloud Run after credentials and project ids are set.'
  ]
};

await fs.writeFile(
  path.join(outDir, 'nemean-module-manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`
);

await fs.writeFile(
  path.join(outDir, 'README.nemean.md'),
  `# ${safeName}\n\nGenerated by Nemean Partners Module Creator.\n\n## Modules\n\n${manifest.selectedModules
    .map((mod) => `- ${mod.name} (${mod.sourceApp})`)
    .join('\n')}\n\n## Required dependency review\n\n${manifest.requiredDependencies
    .map((dep) => `- ${dep}`)
    .join('\n')}\n\n## Next steps\n\n${manifest.nextSteps.map((step) => `- ${step}`).join('\n')}\n`
);

console.log(`Created generated-apps/${safeName}`);
console.log(`Modules: ${selectedModules.map((mod) => mod.id).join(', ')}`);
