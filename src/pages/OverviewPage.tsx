import type { ReactNode } from 'react';

type OverviewPageProps = {
  preview: ReactNode;
  assistant: ReactNode;
  onStart: () => void;
  onChooseModules: () => void;
};

export function OverviewPage({ preview, assistant, onStart, onChooseModules }: OverviewPageProps) {
  return (
    <>
      <section className="hero-panel">
        <div>
          <span className="eyebrow">Module assembly workflow</span>
          <h1>Build a new app by choosing cards, not copying code.</h1>
          <p>
            Use the workflow on the left, then choose modules as cards in the main area. The create, localhost,
            zip, and folder actions are all buttons.
          </p>
          <div className="hero-actions">
            <button type="button" onClick={onStart}>Start app setup</button>
            <button type="button" onClick={onChooseModules}>Choose modules</button>
          </div>
        </div>
        {preview}
      </section>
      <section className="overview-agent">
        {assistant}
      </section>
    </>
  );
}
