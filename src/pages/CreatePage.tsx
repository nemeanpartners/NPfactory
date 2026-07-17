import {
  Archive,
  Cloud,
  Copy,
  ExternalLink,
  FolderOpen,
  MonitorPlay,
  PackageCheck,
  QrCode,
  RefreshCw
} from 'lucide-react';
import type { BusyAction } from '../types';
import type { ReactNode } from 'react';

type CreatePageProps = {
  busyAction: BusyAction;
  folderReady: boolean;
  archiveReady: boolean;
  generatedUrl: string;
  deployedUrl: string;
  safeName: string;
  status: string;
  rolloutToken: string;
  launchUrl: string;
  qrUrl: string;
  compilerMode: 'multi' | 'single';
  preview: ReactNode;
  assistant: ReactNode;
  onCreateAppAndZip: () => void;
  onStartPreview: () => void;
  onDeployWebApp: () => void;
  onZipApp: () => void;
  onOpenFolder: () => void;
  onRegenerateToken: () => void;
  onCopyText: (value: string, label: string) => void;
  onOpenPersonalizedLaunch: () => void;
  onCompilerModeChange: (value: 'multi' | 'single') => void;
  onDownloadZip: () => void;
};

export function CreatePage({
  busyAction,
  folderReady,
  archiveReady,
  generatedUrl,
  deployedUrl,
  safeName,
  status,
  rolloutToken,
  launchUrl,
  qrUrl,
  compilerMode,
  preview,
  assistant,
  onCreateAppAndZip,
  onStartPreview,
  onDeployWebApp,
  onZipApp,
  onOpenFolder,
  onRegenerateToken,
  onCopyText,
  onOpenPersonalizedLaunch,
  onCompilerModeChange,
  onDownloadZip
}: CreatePageProps) {
  return (
    <section className="content-grid">
      <article className="panel main-panel">
        <div className="section-title">
          <PackageCheck size={21} />
          <div>
            <h2>Create and continue</h2>
            <p>Use buttons only. The local helper handles terminal work behind the scenes.</p>
          </div>
        </div>
        <div className="handoff-grid">
          <button type="button" className="primary-handoff" onClick={onCreateAppAndZip} disabled={busyAction !== 'idle'}>
            <PackageCheck size={20} />
            <strong>{busyAction === 'createZip' ? 'Creating package...' : 'Create app + zip'}</strong>
            <span>Builds the folder and prepares the download</span>
          </button>
          <button type="button" onClick={onStartPreview} disabled={busyAction !== 'idle' || !folderReady}>
            <MonitorPlay size={20} />
            <strong>{busyAction === 'preview' ? 'Starting...' : 'Setup localhost'}</strong>
            <span>{generatedUrl || 'Creates a local preview URL'}</span>
          </button>
          <button type="button" onClick={onDeployWebApp} disabled={busyAction !== 'idle' || !folderReady}>
            <Cloud size={20} />
            <strong>{busyAction === 'deploy' ? 'Deploying...' : 'Deploy web link'}</strong>
            <span>{deployedUrl || 'Creates a real Firebase web.app URL'}</span>
          </button>
          <button type="button" onClick={onZipApp} disabled={busyAction !== 'idle' || !folderReady}>
            <Archive size={20} />
            <strong>{busyAction === 'zip' ? 'Packaging...' : 'Prepare zip again'}</strong>
            <span>{archiveReady ? `Saved to Downloads/${safeName}.zip` : 'Creates a portable archive in Downloads'}</span>
          </button>
          <button type="button" onClick={onOpenFolder} disabled={busyAction !== 'idle' || !folderReady}>
            <FolderOpen size={20} />
            <strong>{busyAction === 'open' ? 'Opening...' : 'Open folder'}</strong>
            <span>Continue in Codex from the folder</span>
          </button>
        </div>

        <div className="rollout-grid">
          <section className="rollout-card">
            <QrCode size={20} />
            <strong>Provision token</strong>
            <span>{rolloutToken}</span>
            <div className="mini-actions">
              <button type="button" onClick={onRegenerateToken}>
                <RefreshCw size={14} />
                Regenerate
              </button>
              <button type="button" onClick={() => onCopyText(rolloutToken, 'Token')}>
                <Copy size={14} />
                Copy
              </button>
            </div>
          </section>

          <section className="rollout-card">
            <ExternalLink size={20} />
            <strong>Launch web link</strong>
            <span>{launchUrl}</span>
            <div className="mini-actions">
              <button type="button" onClick={() => onCopyText(launchUrl, 'Launch link')}>
                <Copy size={14} />
                Copy
              </button>
              <button type="button" onClick={onOpenPersonalizedLaunch}>
                Open
                <ExternalLink size={14} />
              </button>
            </div>
          </section>

          <section className="rollout-card qr-card">
            <img src={qrUrl} alt="Launch QR code" />
            <div>
              <strong>QR launch code</strong>
              <span>Scan to open the deployed generated app with the registered tenant token.</span>
            </div>
          </section>

          <section className="rollout-card">
            <Cloud size={20} />
            <strong>Compiler mode</strong>
            <div className="mode-options">
              <button type="button" className={compilerMode === 'multi' ? 'active' : ''} onClick={() => onCompilerModeChange('multi')}>
                Multi-tenant index
              </button>
              <button type="button" className={compilerMode === 'single' ? 'active' : ''} onClick={() => onCompilerModeChange('single')}>
                Single-app lock
              </button>
            </div>
          </section>
        </div>
      </article>
      <aside className="panel result-panel">
        <h3>Handoff status</h3>
        <p>{status}</p>
        {archiveReady && (
          <button className="download-link" type="button" onClick={onDownloadZip}>
            Download zip
            <Archive size={14} />
          </button>
        )}
        {generatedUrl && (
          <a href={generatedUrl} target="_blank" rel="noreferrer">
            Open localhost preview
            <ExternalLink size={14} />
          </a>
        )}
        {deployedUrl && (
          <a href={launchUrl} target="_blank" rel="noreferrer">
            Open deployed web app
            <ExternalLink size={14} />
          </a>
        )}
        <div className="project-card">
          <Cloud size={19} />
          <span>Firebase project: nemean-partners-factory</span>
        </div>
        <div className="inline-preview">
          {preview}
        </div>
        {assistant}
      </aside>
    </section>
  );
}
