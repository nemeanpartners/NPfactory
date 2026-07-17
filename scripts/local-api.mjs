import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createReadStream } from 'node:fs';

const port = Number(process.env.NPMODULECREATOR_API_PORT || 8787);
const runningApps = new Map();
const sourceRoots = {
  'admin-modules': path.join(process.cwd(), 'source-zips', 'admin-modules'),
  'repairsync-sms': path.join(process.cwd(), 'source-zips', 'repairsync-sms'),
  clickdin: path.join(process.cwd(), 'source-zips', 'clickdin')
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true'
  });
  res.end(JSON.stringify(payload));
}

function runNodeScript(scriptPath, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd: process.cwd(),
      env: process.env
    });

    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('close', (code) => {
      resolve({ ok: code === 0, code, output });
    });
  });
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: options.cwd || process.cwd(),
      env: process.env
    });

    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('close', (code) => {
      resolve({ ok: code === 0, code, output });
    });
  });
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { method: 'HEAD' });
      if (response.ok || response.status < 500) {
        return true;
      }
    } catch {
      // Server is not ready yet.
    }
    await wait(700);
  }
  return false;
}

function lastLines(value, count = 18) {
  return value
    .split('\n')
    .filter(Boolean)
    .slice(-count)
    .join('\n');
}

function slugify(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function generatedAppPath(name) {
  return path.join(process.cwd(), 'generated-apps', slugify(name));
}

function hostingSiteIdFor(name) {
  const safeName = slugify(name) || 'app';
  return `npf-${safeName}`.slice(0, 30).replace(/-+$/g, '') || 'npf-app';
}

function firestoreString(value) {
  return { stringValue: String(value || '') };
}

function firestoreTimestamp(value = new Date()) {
  return { timestampValue: value.toISOString() };
}

function firestoreBoolean(value) {
  return { booleanValue: Boolean(value) };
}

function themeToAccentColor(theme) {
  const normalized = String(theme || '').toLowerCase();
  if (normalized.includes('emerald')) return 'emerald';
  if (normalized.includes('indigo')) return 'indigo';
  if (normalized.includes('rose')) return 'rose';
  if (normalized.includes('amber')) return 'amber';
  if (normalized.includes('violet')) return 'violet';
  return 'stone';
}

async function readGeneratedManifest(appDir) {
  try {
    const manifestRaw = await fs.readFile(path.join(appDir, 'nemean-module-manifest.json'), 'utf8');
    return JSON.parse(manifestRaw);
  } catch {
    return null;
  }
}

async function ensureRuntimeAssets(appDir) {
  const firebaseConfigTarget = path.join(appDir, 'firebase-applet-config.json');
  if (await pathExists(firebaseConfigTarget)) return;

  const manifest = await readGeneratedManifest(appDir);
  const sourceApps = [
    ...new Set((manifest?.selectedModules || []).map((mod) => mod.sourceApp).filter(Boolean))
  ];

  for (const sourceApp of sourceApps) {
    const firebaseConfigSource = path.join(sourceRoots[sourceApp] || '', 'firebase-applet-config.json');
    if (await pathExists(firebaseConfigSource)) {
      await fs.copyFile(firebaseConfigSource, firebaseConfigTarget);
      return;
    }
  }
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function ensurePackageDependencies(appDir) {
  const packagePath = path.join(appDir, 'package.json');
  if (!(await pathExists(packagePath))) return false;

  const manifest = await readGeneratedManifest(appDir);
  const sourceApps = [
    ...new Set((manifest?.selectedModules || []).map((mod) => mod.sourceApp).filter(Boolean))
  ];

  if (sourceApps.length === 0) return false;

  const generatedPackage = await readJson(packagePath);
  generatedPackage.name = manifest?.appName || generatedPackage.name;
  generatedPackage.dependencies = generatedPackage.dependencies || {};
  generatedPackage.devDependencies = generatedPackage.devDependencies || {};

  let changed = false;
  for (const sourceApp of sourceApps) {
    const sourcePackagePath = path.join(sourceRoots[sourceApp] || '', 'package.json');
    if (!(await pathExists(sourcePackagePath))) continue;

    const sourcePackage = await readJson(sourcePackagePath);
    for (const [dependency, version] of Object.entries(sourcePackage.dependencies || {})) {
      if (!generatedPackage.dependencies[dependency]) {
        generatedPackage.dependencies[dependency] = version;
        changed = true;
      }
    }

    for (const [dependency, version] of Object.entries(sourcePackage.devDependencies || {})) {
      if (!generatedPackage.devDependencies[dependency]) {
        generatedPackage.devDependencies[dependency] = version;
        changed = true;
      }
    }
  }

  if (changed) {
    await fs.writeFile(packagePath, `${JSON.stringify(generatedPackage, null, 2)}\n`);
  }

  return changed;
}

async function readFirebaseConfig(appDir) {
  const configPath = path.join(appDir, 'firebase-applet-config.json');
  const sourceConfigPath = path.join(sourceRoots['admin-modules'], 'firebase-applet-config.json');
  const targetPath = (await pathExists(configPath)) ? configPath : sourceConfigPath;
  return readJson(targetPath);
}

async function getApplicationDefaultAccessToken() {
  const tokenResult = await runCommand('gcloud', ['auth', 'application-default', 'print-access-token']);
  if (!tokenResult.ok) {
    throw new Error(`Could not get Google application-default credentials.\n\n${lastLines(tokenResult.output)}`);
  }
  return tokenResult.output.trim();
}

async function registerLaunchTenant(appDir, payload) {
  const firebaseConfig = await readFirebaseConfig(appDir);
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const appName = slugify(payload.name || 'nemean-app') || 'nemean-app';
  const clientName = String(payload.clientName || payload.name || appName).trim();
  const token = String(payload.token || '').trim();
  if (!token) throw new Error('A tenant token is required before registering the launch link.');
  if (!projectId) throw new Error('Generated app Firebase config is missing projectId.');

  const docId = `factory_${slugify(token) || appName}`;
  const cleanSlug = slugify(clientName) || appName;
  const now = new Date();
  const accessToken = await getApplicationDefaultAccessToken();
  const documentUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(
    databaseId
  )}/documents/cafes/${encodeURIComponent(docId)}`;
  const settingsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(
    databaseId
  )}/documents/settings/white_label`;
  const accentColor = themeToAccentColor(payload.theme || payload.themeId);

  const documentBody = {
    fields: {
      id: firestoreString(docId),
      name: firestoreString(clientName),
      description: firestoreString(payload.description || 'Generated Nemean distributed app.'),
      imageUrl: firestoreString('https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80'),
      ownerUid: firestoreString('nemean-factory-local-helper'),
      openingHours: firestoreString('8:00 AM - 5:00 PM'),
      prepTime: firestoreString('10-15 mins'),
      pickupLocation: firestoreString('Generated app preview'),
      accentColor: firestoreString(accentColor),
      slug: firestoreString(cleanSlug),
      tenantToken: firestoreString(token),
      rolloutStatus: firestoreString('approved'),
      rolloutAppName: firestoreString(`${clientName} Mobile`),
      factoryAppName: firestoreString(appName),
      singleCafeMode: firestoreBoolean(true),
      createdAt: firestoreTimestamp(now),
      rolloutApprovedAt: firestoreTimestamp(now)
    }
  };

  const settingsBody = {
    fields: {
      singleCafeMode: firestoreBoolean(true),
      defaultCafeId: firestoreString(docId),
      appName: firestoreString(String(payload.displayName || payload.name || clientName)),
      accentColor: firestoreString(accentColor),
      factoryAppName: firestoreString(appName),
      updatedAt: firestoreTimestamp(now)
    }
  };

  const response = await fetch(documentUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(documentBody)
  });

  const resultText = await response.text();
  if (!response.ok) {
    throw new Error(`Could not register tenant token in Firestore (${response.status}).\n\n${lastLines(resultText)}`);
  }

  const settingsResponse = await fetch(settingsUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(settingsBody)
  });

  const settingsText = await settingsResponse.text();
  if (!settingsResponse.ok) {
    throw new Error(`Could not register white-label settings in Firestore (${settingsResponse.status}).\n\n${lastLines(settingsText)}`);
  }

  return {
    projectId,
    databaseId,
    docId,
    token
  };
}

async function ensureHostingSite(siteId) {
  const listResult = await runCommand('firebase', ['hosting:sites:list', '--project', 'nemean-partners-factory']);
  if (listResult.ok && listResult.output.includes(siteId)) return;

  const createResult = await runCommand('firebase', [
    'hosting:sites:create',
    siteId,
    '--project',
    'nemean-partners-factory'
  ]);

  if (!createResult.ok && !createResult.output.includes('already exists')) {
    throw new Error(`Could not create Firebase Hosting site ${siteId}.\n\n${lastLines(createResult.output)}`);
  }
}

async function deployGeneratedApp(appDir, payload) {
  const name = String(payload.name || '').trim();
  const safeName = slugify(name);
  const token = String(payload.token || '').trim();
  const siteId = hostingSiteIdFor(safeName);
  const hostingUrl = `https://${siteId}.web.app`;

  await ensureRuntimeAssets(appDir);
  const packageChanged = await ensurePackageDependencies(appDir);
  if (packageChanged || (await shouldInstallDependencies(appDir))) {
    const installResult = await runCommand('npm', ['install'], { cwd: appDir });
    if (!installResult.ok) {
      throw new Error(`Could not install dependencies before deploy.\n\n${lastLines(installResult.output)}`);
    }
  }

  const registration = await registerLaunchTenant(appDir, payload);
  const buildResult = await runCommand('npm', ['run', 'build'], { cwd: appDir });
  if (!buildResult.ok) {
    throw new Error(`Generated app build failed before deploy.\n\n${lastLines(buildResult.output)}`);
  }

  await ensureHostingSite(siteId);

  const deployConfigDir = path.join(process.cwd(), '.nemean-deploy');
  const deployWorkDir = path.join(deployConfigDir, `${safeName}-deploy`);
  const deployPublicDir = path.join(deployWorkDir, 'public');
  await fs.rm(deployWorkDir, { recursive: true, force: true });
  await fs.mkdir(deployPublicDir, { recursive: true });
  await fs.cp(path.join(appDir, 'dist'), deployPublicDir, { recursive: true });
  await fs.copyFile(path.join(process.cwd(), '.firebaserc'), path.join(deployWorkDir, '.firebaserc'));
  await fs.writeFile(
    path.join(deployWorkDir, 'firebase.json'),
    `${JSON.stringify(
      {
        hosting: {
          site: siteId,
          public: 'public',
          ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
          rewrites: [{ source: '**', destination: '/index.html' }]
        }
      },
      null,
      2
    )}\n`
  );

  await runCommand('firebase', ['login:use', 'christinalucas1216@gmail.com'], { cwd: deployWorkDir });
  const deployResult = await runCommand('firebase', [
    'deploy',
    '--only',
    'hosting',
    '--project',
    'nemean-partners-factory'
  ], { cwd: deployWorkDir });

  if (!deployResult.ok) {
    throw new Error(`Firebase Hosting deploy failed for ${siteId}.\n\n${lastLines(deployResult.output)}`);
  }

  const launchUrl = `${hostingUrl}/?tenant=${encodeURIComponent(token)}`;
  await fs.writeFile(
    path.join(appDir, 'nemean-deployment.json'),
    `${JSON.stringify(
      {
        siteId,
        hostingUrl,
        launchUrl,
        deployedAt: new Date().toISOString(),
        registration
      },
      null,
      2
    )}\n`
  );

  return { siteId, hostingUrl, launchUrl, registration, output: deployResult.output };
}

async function shouldInstallDependencies(appDir) {
  const nodeModulesPath = path.join(appDir, 'node_modules');
  if (!(await pathExists(nodeModulesPath))) return true;

  try {
    const packageStat = await fs.stat(path.join(appDir, 'package.json'));
    const nodeModulesStat = await fs.stat(nodeModulesPath);
    return packageStat.mtimeMs > nodeModulesStat.mtimeMs;
  } catch {
    return true;
  }
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString('utf8');
  return body ? JSON.parse(body) : {};
}

async function runCodexAgent(payload) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      output:
        'OPENAI_API_KEY is not set for the local helper. Add it before starting npm run api to enable the ChatGPT app assistant.'
    };
  }

  const context = {
    appName: payload.appName,
    clientName: payload.clientName,
    description: payload.description,
    selectedModules: payload.modules || []
  };

  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const input = [
    {
      role: 'system',
      content:
        'You are ChatGPT embedded in Nemean Partners Factory. Help design generated customer apps from selected modules. Give practical app pages, module suggestions, preview improvements, and implementation notes. Do not ask for secrets.'
    },
    {
      role: 'user',
      content: `Current generated app context:\n${JSON.stringify(context, null, 2)}`
    },
    ...messages.map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: String(message.content || '')
    }))
  ];

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
      input
    })
  });

  const text = await response.text();
  if (!response.ok) {
    return {
      ok: false,
      output: `OpenAI request failed (${response.status}). ${lastLines(text, 10)}`
    };
  }

  const data = JSON.parse(text);
  const output =
    data.output_text ||
    data.output
      ?.flatMap((item) => item.content || [])
      .map((content) => content.text || '')
      .join('\n')
      .trim();

  return {
    ok: true,
    output: output || 'No assistant response returned.'
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (req.method === 'GET' && req.url === '/api/health') {
    sendJson(res, 200, { ok: true, service: 'nemean-module-local-api' });
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && req.url?.startsWith('/api/download/')) {
    const rawName = decodeURIComponent(req.url.replace('/api/download/', '').replace(/\.zip$/, ''));
    const safeName = slugify(rawName);
    const archivePath = path.join(process.cwd(), 'archives', `${safeName}.zip`);

    try {
      const stat = await fs.stat(archivePath);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename="${safeName}.zip"`,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Private-Network': 'true'
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      createReadStream(archivePath).pipe(res);
    } catch {
      sendJson(res, 404, { ok: false, output: `Zip not found. Create it first: archives/${safeName}.zip` });
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/create-app') {
    try {
      const body = await readRequestBody(req);
      const name = String(body.name || '').trim();
      const modules = Array.isArray(body.modules) ? body.modules.join(',') : '';
      if (!name || !modules) {
        sendJson(res, 400, { ok: false, output: 'Name and modules are required.' });
        return;
      }

      const result = await runNodeScript('scripts/create-app.mjs', [
        '--name',
        name,
        '--modules',
        modules,
        '--display-name',
        String(body.displayName || body.name || name),
        '--description',
        String(body.description || ''),
        '--client-name',
        String(body.clientName || body.name || name),
        '--theme',
        String(body.theme || ''),
        '--force'
      ]);
      sendJson(res, result.ok ? 200 : 500, result);
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'POST' && (req.url === '/api/codex-agent' || req.url === '/api/chatgpt-agent')) {
    try {
      const body = await readRequestBody(req);
      const result = await runCodexAgent(body);
      sendJson(res, result.ok ? 200 : 500, result);
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/zip-app') {
    try {
      const body = await readRequestBody(req);
      const name = String(body.name || '').trim();
      if (!name) {
        sendJson(res, 400, { ok: false, output: 'Name is required.' });
        return;
      }

      const result = await runNodeScript('scripts/zip-app.mjs', ['--name', name]);
      sendJson(res, result.ok ? 200 : 500, result);
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/open-folder') {
    try {
      const body = await readRequestBody(req);
      const name = String(body.name || '').trim();
      const appDir = generatedAppPath(name);
      await fs.access(appDir);
      const result = await runCommand('open', [appDir]);
      sendJson(res, result.ok ? 200 : 500, {
        ...result,
        output: result.ok ? `Opened generated folder: ${appDir}` : result.output
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/register-launch') {
    try {
      const body = await readRequestBody(req);
      const name = String(body.name || '').trim();
      const appDir = generatedAppPath(name);
      await fs.access(appDir);
      await ensureRuntimeAssets(appDir);

      const registration = await registerLaunchTenant(appDir, body);
      sendJson(res, 200, {
        ok: true,
        registration,
        output: `Registered tenant token ${registration.token} in ${registration.projectId}/${registration.databaseId} as cafes/${registration.docId}`
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/deploy-app') {
    try {
      const body = await readRequestBody(req);
      const name = String(body.name || '').trim();
      const appDir = generatedAppPath(name);
      await fs.access(appDir);

      const deployment = await deployGeneratedApp(appDir, body);
      sendJson(res, 200, {
        ok: true,
        url: deployment.launchUrl,
        deployment,
        output: `Deployed ${name} to ${deployment.launchUrl}`
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/start-app') {
    try {
      const body = await readRequestBody(req);
      const name = String(body.name || '').trim();
      const safeName = slugify(name);
      const appDir = generatedAppPath(name);
      await fs.access(appDir);
      await ensureRuntimeAssets(appDir);
      const packageChanged = await ensurePackageDependencies(appDir);

      if (runningApps.has(safeName)) {
        const existing = runningApps.get(safeName);
        sendJson(res, 200, {
          ok: true,
          url: existing.url,
          output: `Local preview is already running at ${existing.url}`
        });
        return;
      }

      const appPort = 4100 + runningApps.size;
      if (packageChanged || (await shouldInstallDependencies(appDir))) {
        const installResult = await runCommand('npm', ['install'], { cwd: appDir });
        if (!installResult.ok) {
          sendJson(res, 500, {
            ok: false,
            output: `Could not install dependencies for generated-apps/${safeName}.\n\n${lastLines(installResult.output)}`
          });
          return;
        }
      }

      const child = spawn('npm', ['run', 'dev', '--', '--host=0.0.0.0', `--port=${appPort}`], {
        cwd: appDir,
        env: {
          ...process.env,
          PORT: String(appPort)
        }
      });

      let output = '';
      child.stdout.on('data', (chunk) => {
        output += chunk.toString();
      });
      child.stderr.on('data', (chunk) => {
        output += chunk.toString();
      });
      child.on('close', () => {
        runningApps.delete(safeName);
      });

      const url = `http://localhost:${appPort}/`;
      runningApps.set(safeName, { child, url });
      const isReady = await waitForHttp(url, 30000);
      if (!isReady) {
        child.kill();
        runningApps.delete(safeName);
        sendJson(res, 500, {
          ok: false,
          output: `The generated app did not start on ${url}.\n\n${lastLines(output)}`
        });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        url,
        output: `Started local preview at ${url}`
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, output: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  sendJson(res, 404, { ok: false, output: 'Not found.' });
});

server.listen(port, () => {
  console.log(`Nemean local module API running at http://localhost:${port}`);
});
