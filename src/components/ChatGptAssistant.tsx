import { Bot, Copy, Sparkles } from 'lucide-react';
import type { AgentMessage } from '../types';

type ChatGptAssistantProps = {
  messages: AgentMessage[];
  input: string;
  busy: boolean;
  onInputChange: (value: string) => void;
  onAsk: () => void;
  onCopyCodexPrompt: () => void;
};

export function ChatGptAssistant({ messages, input, busy, onInputChange, onAsk, onCopyCodexPrompt }: ChatGptAssistantProps) {
  return (
    <section className="agent-panel">
      <div>
        <Bot size={18} />
        <strong>Codex app assistant</strong>
      </div>
      <div className="codex-connect-card">
        <span>Use your Codex subscription in the desktop app. This panel prepares the build prompt and API mode stays optional.</span>
        <button type="button" onClick={onCopyCodexPrompt}>
          <Copy size={14} />
          Copy Codex prompt
        </button>
      </div>
      <div className="agent-messages">
        {messages.map((message, index) => (
          <p key={`${message.role}-${index}`} className={message.role}>
            {message.content}
          </p>
        ))}
      </div>
      <div className="agent-input">
        <input
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onAsk();
          }}
          placeholder="Ask what to add or change"
        />
        <button type="button" onClick={onAsk} disabled={busy || !input.trim()}>
          {busy ? 'Thinking' : 'Ask'}
        </button>
      </div>
    </section>
  );
}
