import { Coffee, Plus, ShoppingCart } from 'lucide-react';
import type { ModuleDefinition, ThemeChoice } from '../types';

type MiniAppPreviewProps = {
  appName: string;
  safeName: string;
  clientName: string;
  description: string;
  theme: ThemeChoice;
  selectedModules: ModuleDefinition[];
  selectedCount: number;
  rolloutToken: string;
};

export function MiniAppPreview({
  appName,
  safeName,
  clientName,
  description,
  theme,
  selectedModules,
  selectedCount,
  rolloutToken
}: MiniAppPreviewProps) {
  return (
    <section className="app-preview-panel">
      <aside className="storefront-preview-menu">
        <div className="storefront-logo">
          <Coffee size={18} />
        </div>
        <strong>{appName || safeName}</strong>
        <span>{clientName}</span>
        <nav>
          {['Storefront', 'Menu', 'Orders', 'Profile'].map((page, index) => (
            <button type="button" key={page} className={index === 0 ? 'active' : ''}>
              {page}
            </button>
          ))}
        </nav>
      </aside>
      <main className="storefront-preview-body">
        <div className="storefront-hero-preview">
          <div>
            <span>
              <Coffee size={12} />
              White-label customer app
            </span>
            <h3>{appName || safeName}</h3>
            <p>{description}</p>
            <div>
              <small>Open today</small>
              <small>10-15 mins</small>
              <small>{theme.name}</small>
            </div>
          </div>
        </div>
        <div className="storefront-content-preview">
          <section>
            <div className="preview-topline">
              <span>Menu preview</span>
              <strong>{selectedCount} modules</strong>
            </div>
            <div className="preview-page-grid">
              {selectedModules.slice(0, 4).map((module, index) => (
                <article key={module.id}>
                  <span>{module.category}</span>
                  <strong>{module.name}</strong>
                  <p>{module.summary}</p>
                  <button type="button">
                    <Plus size={12} />
                    Add
                  </button>
                  <em>${(4.5 + index * 1.25).toFixed(2)}</em>
                </article>
              ))}
            </div>
          </section>
          <aside>
            <ShoppingCart size={18} />
            <strong>Checkout</strong>
            <p>Tenant token: {rolloutToken}</p>
            <div>
              <span>Subtotal</span>
              <b>$18.75</b>
            </div>
          </aside>
        </div>
      </main>
    </section>
  );
}
