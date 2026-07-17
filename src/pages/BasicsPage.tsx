import type { ReactNode } from 'react';
import { Sparkles, Wand2 } from 'lucide-react';
import type { Recipe } from '../types';

type BasicsPageProps = {
  appName: string;
  clientName: string;
  description: string;
  recipes: Recipe[];
  preview: ReactNode;
  assistant: ReactNode;
  onAppNameChange: (value: string) => void;
  onClientNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onApplyRecipe: (recipe: Recipe) => void;
};

export function BasicsPage({
  appName,
  clientName,
  description,
  recipes,
  preview,
  assistant,
  onAppNameChange,
  onClientNameChange,
  onDescriptionChange,
  onApplyRecipe
}: BasicsPageProps) {
  return (
    <section className="content-grid">
      <article className="panel main-panel">
        <div className="section-title">
          <Wand2 size={21} />
          <div>
            <h2>App basics</h2>
            <p>Name the app and describe what it should become.</p>
          </div>
        </div>
        <label>
          App name
          <input value={appName} onChange={(event) => onAppNameChange(event.target.value)} />
        </label>
        <label>
          Client or brand
          <input value={clientName} onChange={(event) => onClientNameChange(event.target.value)} />
        </label>
        <label>
          App description
          <textarea value={description} onChange={(event) => onDescriptionChange(event.target.value)} />
        </label>
      </article>
      <aside className="panel">
        <h3>Quick starts</h3>
        <div className="recipe-list">
          {recipes.map((recipe) => (
            <button type="button" key={recipe.id} onClick={() => onApplyRecipe(recipe)}>
              <Sparkles size={18} />
              <strong>{recipe.name}</strong>
              <span>{recipe.description}</span>
            </button>
          ))}
        </div>
        <div className="inline-preview">
          {preview}
        </div>
        {assistant}
      </aside>
    </section>
  );
}
