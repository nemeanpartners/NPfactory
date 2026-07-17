import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ExternalLink, Factory } from 'lucide-react';
import {
  compactOutput,
  hostingSiteIdFor,
  moduleList,
  recipes,
  slugify,
  themes,
  workflow
} from './appData';
import { AppSimulator } from './components/AppSimulator';
import { ChatGptAssistant } from './components/ChatGptAssistant';
import { MiniAppPreview } from './components/MiniAppPreview';
import { BasicsPage } from './pages/BasicsPage';
import { CreatePage } from './pages/CreatePage';
import { ModulesPage } from './pages/ModulesPage';
import { OverviewPage } from './pages/OverviewPage';
import { PreviewPage } from './pages/PreviewPage';
import { ThemePage } from './pages/ThemePage';
import type { AgentMessage, BusyAction, LocalResponse, Recipe } from './types';
import './styles.css';

const routePaths = ['/overview', '/basics', '/theme', '/modules', '/preview', '/create'];

function stepFromPath(pathname: string) {
  const normalizedPath = pathname.replace(/\/+$/g, '') || '/';
  if (normalizedPath === '/') return 0;
  const index = routePaths.indexOf(normalizedPath);
  return index === -1 ? 0 : index;
}

function App() {
  const [activeStep, setActiveStepState] = useState(() => {
    const pathStep = stepFromPath(window.location.pathname);
    if (window.location.pathname !== '/') return pathStep;
    const saved = Number(window.localStorage.getItem('nemean-factory-step'));
    return Number.isInteger(saved) && saved >= 0 && saved < workflow.length ? saved : 0;
  });
  const [selected, setSelected] = useState<string[]>(recipes[0].modules);
  const [appName, setAppName] = useState('Nemean Client Admin');
  const [description, setDescription] = useState('A clean modular admin app assembled from proven Nemean modules.');
  const [clientName, setClientName] = useState('Nemean Partners');
  const [themeId, setThemeId] = useState('studio');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [busyAction, setBusyAction] = useState<BusyAction>('idle');
  const [status, setStatus] = useState('Choose a recipe, then review modules as cards.');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [deployedUrl, setDeployedUrl] = useState('');
  const [archiveReady, setArchiveReady] = useState(false);
  const [folderReady, setFolderReady] = useState(false);
  const [rolloutToken, setRolloutToken] = useState('tok-nemean-720');
  const [compilerMode, setCompilerMode] = useState<'multi' | 'single'>('single');
  const [agentMessages, setAgentMessages] = useState<AgentMessage[]>([
    {
      role: 'assistant',
      content:
        'Use this panel to plan the generated app. Copy the Codex prompt to continue with your Codex subscription, or use Ask when API mode is connected.'
    }
  ]);
  const [agentInput, setAgentInput] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);

  const categories = useMemo(() => ['All', ...Array.from(new Set(moduleList.map((module) => module.category))).sort()], []);
  const selectedModules = useMemo(() => moduleList.filter((module) => selected.includes(module.id)), [selected]);
  const filteredModules = useMemo(() => {
    const search = query.trim().toLowerCase();
    return moduleList.filter((module) => {
      const matchesCategory = category === 'All' || module.category === category;
      const matchesSearch =
        !search ||
        [module.name, module.category, module.sourceApp, module.summary, module.notes].join(' ').toLowerCase().includes(search);
      return matchesCategory && matchesSearch;
    });
  }, [category, query]);

  const activeTheme = themes.find((theme) => theme.id === themeId) || themes[0];
  const safeName = slugify(appName) || 'nemean-app';
  const downloadUrl = `http://localhost:8787/api/download/${safeName}.zip`;
  const expectedHostingUrl = `https://${hostingSiteIdFor(safeName)}.web.app`;
  const deployedAppBaseUrl = deployedUrl ? deployedUrl.replace(/\/$/, '') : expectedHostingUrl;
  const launchUrl = `${deployedAppBaseUrl}/?tenant=${encodeURIComponent(rolloutToken)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=10&data=${encodeURIComponent(launchUrl)}`;

  useEffect(() => {
    const onPopState = () => {
      const nextStep = stepFromPath(window.location.pathname);
      setActiveStepState(nextStep);
      window.localStorage.setItem('nemean-factory-step', String(nextStep));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setActiveStep = (step: number) => {
    const nextPath = routePaths[step] || '/overview';
    setActiveStepState(step);
    window.localStorage.setItem('nemean-factory-step', String(step));
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const resetOutputs = () => {
    setFolderReady(false);
    setArchiveReady(false);
    setGeneratedUrl('');
    setDeployedUrl('');
  };

  const toggleModule = (id: string) => {
    setSelected((current) => {
      resetOutputs();
      if (current.includes(id)) {
        return current.length === 1 ? current : current.filter((item) => item !== id);
      }
      return [...current, id];
    });
  };

  const applyRecipe = (recipe: Recipe) => {
    setSelected(recipe.modules);
    setAppName(`Nemean ${recipe.name}`);
    setDescription(recipe.description);
    resetOutputs();
    setActiveStep(3);
  };

  const localPost = async (endpoint: string, action: BusyAction) => {
    setBusyAction(action);
    setStatus('Working...');

    try {
      const response = await fetch(`http://localhost:8787/api/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: safeName,
          displayName: appName,
          modules: selected,
          description,
          clientName,
          token: rolloutToken,
          theme: activeTheme.name
        })
      });
      const result = (await response.json()) as LocalResponse;
      if (!response.ok || !result.ok) {
        setStatus(result.output || 'The action could not finish.');
        return result;
      }
      setStatus(compactOutput(result.output || 'Done.'));
      return result;
    } catch (error) {
      setStatus(`Local helper is not running. Start npm run api, then press the button again. ${error instanceof Error ? error.message : ''}`);
      return { ok: false };
    } finally {
      setBusyAction('idle');
    }
  };

  const createAppAndZip = async () => {
    setActiveStep(5);
    setBusyAction('createZip');
    setStatus('Connecting to the local helper...');

    try {
      await fetch('http://localhost:8787/api/health');
      setStatus('Creating app folder...');

      const createResponse = await fetch('http://localhost:8787/api/create-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: safeName,
          displayName: appName,
          modules: selected,
          description,
          clientName,
          theme: activeTheme.name
        })
      });
      const createResult = (await createResponse.json()) as LocalResponse;
      if (!createResponse.ok || !createResult.ok) {
        setStatus(createResult.output || 'The app folder could not be created.');
        return;
      }

      setFolderReady(true);
      setStatus('Packaging zip...');

      const zipResponse = await fetch('http://localhost:8787/api/zip-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: safeName })
      });
      const zipResult = (await zipResponse.json()) as LocalResponse;
      if (!zipResponse.ok || !zipResult.ok) {
        setStatus(zipResult.output || 'The zip could not be created.');
        return;
      }

      setArchiveReady(true);
      setStatus('Deploying real web link...');

      const deployResponse = await fetch('http://localhost:8787/api/deploy-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: safeName,
          displayName: appName,
          token: rolloutToken,
          description,
          clientName,
          theme: activeTheme.name
        })
      });
      const deployResult = (await deployResponse.json()) as LocalResponse;
      if (!deployResponse.ok || !deployResult.ok || !deployResult.url) {
        setStatus(deployResult.output || 'The real web link could not be deployed.');
        return;
      }

      setDeployedUrl(deployResult.deployment?.hostingUrl || deployResult.url.replace(/\?.*$/, '').replace(/\/$/, ''));
      setStatus(`Ready. ${safeName}.zip is in Downloads and the real web link is ${deployResult.url}`);
    } catch (error) {
      setStatus(
        `Local helper is not reachable from Chrome. Keep this terminal helper running: npm run api. Then press Create app + zip again. ${
          error instanceof Error ? error.message : ''
        }`
      );
    } finally {
      setBusyAction('idle');
    }
  };

  const zipApp = async () => {
    const result = await localPost('zip-app', 'zip');
    if (result.ok) {
      setArchiveReady(true);
      setStatus(`Zip is ready and copied to Downloads/${safeName}.zip`);
    }
  };

  const downloadZip = async () => {
    setStatus('Preparing browser download...');
    try {
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        setStatus('The zip is not available yet. Press Create app + zip first.');
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${safeName}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setStatus(`Downloaded ${safeName}.zip. A copy is also saved in your Downloads folder by the helper.`);
    } catch (error) {
      setStatus(`Could not download from the local helper. Make sure npm run api is running. ${error instanceof Error ? error.message : ''}`);
    }
  };

  const startPreview = async () => {
    const result = await localPost('start-app', 'preview');
    if (result.ok && result.url) {
      setGeneratedUrl(result.url);
      setStatus(`Local preview is running at ${result.url}`);
    }
  };

  const deployWebApp = async () => {
    const result = await localPost('deploy-app', 'deploy');
    if (result.ok && result.url) {
      setDeployedUrl(result.deployment?.hostingUrl || result.url.replace(/\?.*$/, '').replace(/\/$/, ''));
      setStatus(`Real web link is ready: ${result.url}`);
    }
  };

  const openPersonalizedLaunch = async () => {
    const finalUrl = `${launchUrl}${launchUrl.includes('?') ? '&' : '?'}launch=${Date.now()}`;
    const launchWindow = window.open(finalUrl, '_blank');
    if (!launchWindow) {
      window.location.href = finalUrl;
    }
    setStatus(`Opened real deployed app link: ${launchUrl}`);

    try {
      const response = await fetch('http://localhost:8787/api/register-launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: safeName,
          displayName: appName,
          token: rolloutToken,
          description,
          clientName,
          theme: activeTheme.name
        })
      });
      const result = (await response.json()) as LocalResponse;
      if (response.ok && result.ok) {
        setDeployedUrl(expectedHostingUrl);
        setStatus(`Opened and registered real deployed app link: ${launchUrl}`);
      }
    } catch {
      setStatus(`Opened real deployed app link: ${launchUrl}. Start the local helper if you need to re-register the token.`);
    }
  };

  const openFolder = async () => {
    const result = await localPost('open-folder', 'open');
    if (result.ok) {
      setStatus(`Opened generated-apps/${safeName} in Finder.`);
    }
  };

  const regenerateToken = () => {
    const appPart = safeName.slice(0, 12) || 'app';
    setRolloutToken(`tok-${appPart}-${Math.floor(100 + Math.random() * 900)}`);
  };

  const copyText = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    setStatus(`${label} copied.`);
  };

  const copyCodexPrompt = async () => {
    const prompt = [
      `Build out the generated app "${appName}" for ${clientName}.`,
      `Description: ${description}`,
      `Theme: ${activeTheme.name}`,
      '',
      'Selected modules:',
      ...selectedModules.map((module) => `- ${module.name} (${module.sourceApp}/${module.category}): ${module.summary}`),
      '',
      'Make the generated app feel complete with real pages, side navigation, app-specific dashboard views, module workflows, Firebase-ready config, and polished responsive UI.'
    ].join('\n');
    await navigator.clipboard.writeText(prompt);
    setStatus('Codex build prompt copied. Paste it into this Codex task or use it after opening the generated folder.');
  };

  const askAgent = async () => {
    const prompt = agentInput.trim();
    if (!prompt || agentBusy) return;
    const nextMessages: AgentMessage[] = [...agentMessages, { role: 'user', content: prompt }];
    setAgentMessages(nextMessages);
    setAgentInput('');
    setAgentBusy(true);
    try {
      const response = await fetch('http://localhost:8787/api/chatgpt-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages,
          appName,
          description,
          clientName,
          modules: selectedModules.map((module) => ({
            name: module.name,
            category: module.category,
            summary: module.summary,
            sourceApp: module.sourceApp
          }))
        })
      });
      const result = (await response.json()) as { ok: boolean; output?: string };
      setAgentMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: result.ok
            ? result.output || 'No response.'
            : 'API mode is not connected here. Use Copy Codex prompt with your Codex desktop subscription, or add OPENAI_API_KEY before starting npm run api.'
        }
      ]);
    } catch (error) {
      setAgentMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: `The local helper is not reachable. Use Copy Codex prompt now, or start npm run api for API mode. ${
            error instanceof Error ? error.message : ''
          }`
        }
      ]);
    } finally {
      setAgentBusy(false);
    }
  };

  const assistant = (
    <ChatGptAssistant
      messages={agentMessages}
      input={agentInput}
      busy={agentBusy}
      onInputChange={setAgentInput}
      onAsk={askAgent}
      onCopyCodexPrompt={copyCodexPrompt}
    />
  );

  const miniPreview = (
    <MiniAppPreview
      appName={appName}
      safeName={safeName}
      clientName={clientName}
      description={description}
      theme={activeTheme}
      selectedModules={selectedModules}
      selectedCount={selected.length}
      rolloutToken={rolloutToken}
    />
  );

  const simulator = (
    <AppSimulator
      appName={appName}
      safeName={safeName}
      clientName={clientName}
      description={description}
      theme={activeTheme}
      selectedModules={selectedModules}
      selectedCount={selected.length}
      agentMessages={agentMessages}
      agentInput={agentInput}
      agentBusy={agentBusy}
      onAgentInputChange={setAgentInput}
      onAskAgent={askAgent}
      onCopyCodexPrompt={copyCodexPrompt}
    />
  );

  return (
    <main className="app-shell">
      <aside className="workflow-sidebar">
        <div className="brand-block">
          <div className="brand-mark">
            <Factory size={22} />
          </div>
          <div>
            <span>Nemean Partners</span>
            <strong>Factory</strong>
          </div>
        </div>

        <nav className="workflow-nav">
          {workflow.map((item, index) => {
            const Icon = item.icon;
            return (
              <button type="button" key={item.label} className={activeStep === index ? 'active' : ''} onClick={() => setActiveStep(index)}>
                <span>{index + 1}</span>
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <section className="side-summary">
          <span>Current app</span>
          <strong>{safeName}</strong>
          <p>{selected.length} modules selected</p>
          <div>
            {activeTheme.swatches.map((color) => (
              <i key={color} style={{ background: color }} />
            ))}
          </div>
        </section>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <span>Firebase project</span>
            <strong>nemean-partners-factory</strong>
          </div>
          <a href="https://nemean-partners-factory.web.app" target="_blank" rel="noreferrer">
            Live builder
            <ExternalLink size={15} />
          </a>
        </header>

        {activeStep === 0 && (
          <OverviewPage preview={miniPreview} assistant={assistant} onStart={() => setActiveStep(1)} onChooseModules={() => setActiveStep(3)} />
        )}
        {activeStep === 1 && (
          <BasicsPage
            appName={appName}
            clientName={clientName}
            description={description}
            recipes={recipes}
            preview={miniPreview}
            assistant={assistant}
            onAppNameChange={setAppName}
            onClientNameChange={setClientName}
            onDescriptionChange={setDescription}
            onApplyRecipe={applyRecipe}
          />
        )}
        {activeStep === 2 && <ThemePage themes={themes} themeId={themeId} onThemeChange={setThemeId} />}
        {activeStep === 3 && (
          <ModulesPage
            selected={selected}
            categories={categories}
            category={category}
            query={query}
            modules={filteredModules}
            onCategoryChange={setCategory}
            onQueryChange={setQuery}
            onToggleModule={toggleModule}
          />
        )}
        {activeStep === 4 && <PreviewPage selectedCount={selected.length} simulator={simulator} />}
        {activeStep === 5 && (
          <CreatePage
            busyAction={busyAction}
            folderReady={folderReady}
            archiveReady={archiveReady}
            generatedUrl={generatedUrl}
            deployedUrl={deployedUrl}
            safeName={safeName}
            status={status}
            rolloutToken={rolloutToken}
            launchUrl={launchUrl}
            qrUrl={qrUrl}
            compilerMode={compilerMode}
            preview={miniPreview}
            assistant={assistant}
            onCreateAppAndZip={createAppAndZip}
            onStartPreview={startPreview}
            onDeployWebApp={deployWebApp}
            onZipApp={zipApp}
            onOpenFolder={openFolder}
            onRegenerateToken={regenerateToken}
            onCopyText={copyText}
            onOpenPersonalizedLaunch={openPersonalizedLaunch}
            onCompilerModeChange={setCompilerMode}
            onDownloadZip={downloadZip}
          />
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
