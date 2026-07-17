import { Check, Search } from 'lucide-react';
import { sourceLabel } from '../appData';
import type { ModuleDefinition } from '../types';

type ModulesPageProps = {
  selected: string[];
  categories: string[];
  category: string;
  query: string;
  modules: ModuleDefinition[];
  onCategoryChange: (value: string) => void;
  onQueryChange: (value: string) => void;
  onToggleModule: (id: string) => void;
};

export function ModulesPage({
  selected,
  categories,
  category,
  query,
  modules,
  onCategoryChange,
  onQueryChange,
  onToggleModule
}: ModulesPageProps) {
  return (
    <section className="modules-step">
      <div className="modules-header">
        <div>
          <span className="eyebrow">Choose modules</span>
          <h2>Modules are cards now.</h2>
          <p>Select exactly what Codex should pull into the generated app.</p>
        </div>
        <div className="module-count">
          <strong>{selected.length}</strong>
          <span>selected</span>
        </div>
      </div>

      <div className="module-controls">
        <div className="search-box">
          <Search size={18} />
          <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Search module cards" />
        </div>
        <div className="category-pills">
          {categories.map((item) => (
            <button type="button" key={item} className={category === item ? 'active' : ''} onClick={() => onCategoryChange(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="module-card-grid">
        {modules.map((module) => {
          const isSelected = selected.includes(module.id);
          return (
            <article key={module.id} className={isSelected ? 'module-card selected' : 'module-card'}>
              <button type="button" className="select-button" onClick={() => onToggleModule(module.id)} aria-label={`Toggle ${module.name}`}>
                {isSelected && <Check size={17} />}
              </button>
              <div className="module-tags">
                <span>{module.category}</span>
                <span>{sourceLabel(module.sourceApp)}</span>
              </div>
              <h3>{module.name}</h3>
              <p>{module.summary}</p>
              <footer>
                <span>{module.files.length} file groups</span>
                <span>{module.dependencies?.length || 0} deps</span>
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
