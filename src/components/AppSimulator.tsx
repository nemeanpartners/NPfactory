import { Bot, CalendarDays, Coffee, MessageSquare, Package, Search, ShieldCheck, Ticket, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModuleDefinition, ThemeChoice } from '../types';
import { ChatGptAssistant } from './ChatGptAssistant';
import type { AgentMessage } from '../types';

type AppSimulatorProps = {
  appName: string;
  safeName: string;
  clientName: string;
  description: string;
  theme: ThemeChoice;
  selectedModules: ModuleDefinition[];
  selectedCount: number;
  agentMessages: AgentMessage[];
  agentInput: string;
  agentBusy: boolean;
  onAgentInputChange: (value: string) => void;
  onAskAgent: () => void;
  onCopyCodexPrompt: () => void;
};

function hasModule(modules: ModuleDefinition[], pattern: RegExp) {
  return modules.some((module) => pattern.test(`${module.id} ${module.name} ${module.category}`));
}

function buildPreviewPages(modules: ModuleDefinition[]) {
  const pages = ['Overview'];
  if (hasModule(modules, /booking|reservation/i)) pages.push('Bookings');
  if (hasModule(modules, /order|storefront|menu|kds|cafe/i)) pages.push('Orders');
  if (hasModule(modules, /ticket|repair|workflow|parts/i)) pages.push('Repair desk');
  if (hasModule(modules, /crm|customer|company|tenant|admin/i)) pages.push('Customers');
  if (hasModule(modules, /message|sms|chat|conversation|insight/i)) pages.push('Messages');
  if (hasModule(modules, /analytics|dashboard|report|insight/i)) pages.push('Analytics');
  if (pages.length === 1) pages.push('Modules');
  return pages;
}

function OverviewPage({ appName, description, selectedCount }: { appName: string; description: string; selectedCount: number }) {
  return (
    <section className="actual-preview-page">
      <div className="actual-hero">
        <span>Generated customer app</span>
        <h2>{appName}</h2>
        <p>{description}</p>
      </div>
      <div className="actual-metric-grid">
        <article>
          <strong>{selectedCount}</strong>
          <span>modules compiled</span>
        </article>
        <article>
          <strong>Live</strong>
          <span>tenant token ready</span>
        </article>
        <article>
          <strong>Web</strong>
          <span>Firebase-ready build</span>
        </article>
      </div>
    </section>
  );
}

function BookingsPage() {
  return (
    <section className="actual-preview-page">
      <div className="preview-toolbar">
        <strong>Bookings</strong>
        <button type="button">New booking</button>
      </div>
      <div className="booking-board">
        {['9:00 Consultation', '10:30 Repair intake', '12:00 Pickup', '2:30 Install visit'].map((item) => (
          <article key={item}>
            <CalendarDays size={18} />
            <span>{item}</span>
            <strong>Confirmed</strong>
          </article>
        ))}
      </div>
    </section>
  );
}

function OrdersPage() {
  return (
    <section className="actual-preview-page">
      <div className="storefront-real-preview">
        <div>
          <Coffee size={28} />
          <h3>Storefront</h3>
          <p>Browse menu items, lock to a tenant token, and checkout from the generated app.</p>
        </div>
        <aside>
          {['Latte', 'Booking deposit', 'Service kit'].map((item, index) => (
            <article key={item}>
              <span>{item}</span>
              <strong>${(5 + index * 8).toFixed(2)}</strong>
            </article>
          ))}
        </aside>
      </div>
    </section>
  );
}

function RepairDeskPage() {
  return (
    <section className="actual-preview-page">
      <div className="kanban-preview">
        {['New', 'In progress', 'Ready'].map((column, index) => (
          <div key={column}>
            <strong>{column}</strong>
            <article>
              <Ticket size={16} />
              <span>{['Screen repair', 'Parts order', 'Customer pickup'][index]}</span>
            </article>
            <article>
              <Package size={16} />
              <span>{['Diagnostics', 'Awaiting Xero sync', 'Invoice sent'][index]}</span>
            </article>
          </div>
        ))}
      </div>
    </section>
  );
}

function CustomersPage() {
  return (
    <section className="actual-preview-page">
      <div className="preview-toolbar">
        <strong>Customers</strong>
        <div>
          <Search size={15} />
          <span>Search records</span>
        </div>
      </div>
      <div className="customer-table-preview">
        {['Nemean Partners', 'Tester client', 'Corporate tenant'].map((name) => (
          <article key={name}>
            <Users size={18} />
            <strong>{name}</strong>
            <span>Active customer profile</span>
          </article>
        ))}
      </div>
    </section>
  );
}

function MessagesPage() {
  return (
    <section className="actual-preview-page">
      <div className="chat-preview">
        <aside>
          {['SMS thread', 'Conversation analyser', 'Message insights'].map((item) => (
            <button type="button" key={item}>{item}</button>
          ))}
        </aside>
        <main>
          <p className="incoming">Customer asked about booking availability.</p>
          <p className="outgoing">Suggested reply generated from selected modules.</p>
          <p className="incoming">Intent: high priority follow-up.</p>
        </main>
      </div>
    </section>
  );
}

function AnalyticsPage() {
  return (
    <section className="actual-preview-page">
      <div className="analytics-preview">
        {[62, 38, 78, 51].map((height, index) => (
          <article key={height}>
            <div style={{ height: `${height}%` }} />
            <span>{['Leads', 'Orders', 'Messages', 'Bookings'][index]}</span>
          </article>
        ))}
      </div>
    </section>
  );
}

function ModulesPage({ modules }: { modules: ModuleDefinition[] }) {
  return (
    <section className="actual-preview-page">
      <div className="module-runtime-preview">
        {modules.slice(0, 8).map((module) => (
          <article key={module.id}>
            <ShieldCheck size={17} />
            <strong>{module.name}</strong>
            <span>{module.category}</span>
          </article>
        ))}
      </div>
    </section>
  );
}

export function AppSimulator({
  appName,
  safeName,
  clientName,
  description,
  theme,
  selectedModules,
  selectedCount,
  agentMessages,
  agentInput,
  agentBusy,
  onAgentInputChange,
  onAskAgent,
  onCopyCodexPrompt
}: AppSimulatorProps) {
  const pages = useMemo(() => buildPreviewPages(selectedModules), [selectedModules]);
  const [activePage, setActivePage] = useState(pages[0]);
  const page = pages.includes(activePage) ? activePage : pages[0];
  const displayName = appName || safeName;

  return (
    <section className="studio-preview">
      <header className="studio-preview-topbar">
        <div>
          <span>Generated app preview</span>
          <strong>{displayName}</strong>
        </div>
        <div className="studio-status">
          <span>{clientName}</span>
          <span>{theme.name}</span>
        </div>
      </header>

      <div className="studio-preview-body">
        <aside className="studio-app-menu">
          <div className="studio-app-mark">
            <Coffee size={18} />
          </div>
          <strong>{displayName}</strong>
          <p>{description}</p>
          <nav>
            {pages.map((item) => (
              <button type="button" key={item} className={page === item ? 'active' : ''} onClick={() => setActivePage(item)}>
                {item}
              </button>
            ))}
          </nav>
        </aside>

        <main className="studio-canvas actual-app-canvas">
          {page === 'Overview' && <OverviewPage appName={displayName} description={description} selectedCount={selectedCount} />}
          {page === 'Bookings' && <BookingsPage />}
          {page === 'Orders' && <OrdersPage />}
          {page === 'Repair desk' && <RepairDeskPage />}
          {page === 'Customers' && <CustomersPage />}
          {page === 'Messages' && <MessagesPage />}
          {page === 'Analytics' && <AnalyticsPage />}
          {page === 'Modules' && <ModulesPage modules={selectedModules} />}
        </main>

        <aside className="studio-bot">
          <div>
            <Bot size={18} />
            <strong>Codex preview assistant</strong>
          </div>
          <ChatGptAssistant
            messages={agentMessages}
            input={agentInput}
            busy={agentBusy}
            onInputChange={onAgentInputChange}
            onAsk={onAskAgent}
            onCopyCodexPrompt={onCopyCodexPrompt}
          />
        </aside>
      </div>
    </section>
  );
}
