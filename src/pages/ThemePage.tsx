import { Palette } from 'lucide-react';
import type { ThemeChoice } from '../types';

type ThemePageProps = {
  themes: ThemeChoice[];
  themeId: string;
  onThemeChange: (value: string) => void;
};

export function ThemePage({ themes, themeId, onThemeChange }: ThemePageProps) {
  return (
    <section className="panel">
      <div className="section-title">
        <Palette size={21} />
        <div>
          <h2>Theme</h2>
          <p>Pick the direction Codex should use when building out the selected app.</p>
        </div>
      </div>
      <div className="theme-grid">
        {themes.map((theme) => (
          <button type="button" key={theme.id} className={themeId === theme.id ? 'active' : ''} onClick={() => onThemeChange(theme.id)}>
            <div className="swatches">
              {theme.swatches.map((color) => (
                <span key={color} style={{ background: color }} />
              ))}
            </div>
            <strong>{theme.name}</strong>
            <small>{theme.description}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
