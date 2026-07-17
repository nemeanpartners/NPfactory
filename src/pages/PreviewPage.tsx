import type { ReactNode } from 'react';

type PreviewPageProps = {
  selectedCount: number;
  simulator: ReactNode;
};

export function PreviewPage({ selectedCount, simulator }: PreviewPageProps) {
  return (
    <section className="preview-step">
      <div className="modules-header">
        <div>
          <span className="eyebrow">Preview</span>
          <h2>See the app before creating it.</h2>
          <p>This preview renders actual generated-app pages from the modules selected for this build.</p>
        </div>
        <div className="module-count">
          <strong>{selectedCount}</strong>
          <span>modules</span>
        </div>
      </div>
      {simulator}
    </section>
  );
}
