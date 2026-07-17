import {
  Eye,
  LayoutDashboard,
  PackageCheck,
  Palette,
  Sparkles,
  Wand2
} from 'lucide-react';
import modules from '../data/modules.json';
import type { ModuleDefinition, Recipe, ThemeChoice } from './types';

export const moduleList = modules as ModuleDefinition[];

export const recipes: Recipe[] = [
  {
    id: 'admin',
    name: 'Admin hub',
    description: 'Internal tools, CRM, messaging and tenant setup.',
    modules: ['core-admin-shell', 'admin-company-token-builder', 'admin-white-label-branding', 'admin-tenant-qr-rollout', 'auth-providers-guards', 'settings-suite']
  },
  {
    id: 'repair',
    name: 'Repair platform',
    description: 'Tickets, parts, customers, invoices and dashboards.',
    modules: ['repairsync-app-shell', 'repair-bookings-intake', 'tickets-list-kanban', 'ticket-detail-workflow', 'workflow-template-engine', 'ticket-workflow-automation', 'parts-orders', 'invoices-receipts']
  },
  {
    id: 'ordering',
    name: 'Ordering and bookings',
    description: 'Storefront, bookings, menu management, KDS and tenant rollout.',
    modules: ['admin-cafe-ordering-storefront', 'admin-bookings-reservations', 'admin-cafe-kds-orders', 'admin-menu-management', 'admin-tenant-qr-rollout']
  },
  {
    id: 'mobile',
    name: 'Mobile social app',
    description: 'Chat, profiles, subscriptions and app wrappers.',
    modules: ['clickdin-main-layout', 'clickdin-conversations', 'clickdin-message-insights', 'clickdin-conversation-analyser', 'clickdin-payments-subscriptions', 'clickdin-push-notifications']
  }
];

export const themes: ThemeChoice[] = [
  {
    id: 'studio',
    name: 'Studio',
    description: 'Soft white, ink, and citrus action states.',
    swatches: ['#f8faf7', '#10241c', '#dfff55']
  },
  {
    id: 'operator',
    name: 'Operator',
    description: 'Dense, practical, and admin-first.',
    swatches: ['#f6f7f4', '#26352d', '#6fa184']
  },
  {
    id: 'mobile',
    name: 'Mobile',
    description: 'Simple cards, bright actions, compact flows.',
    swatches: ['#ffffff', '#171923', '#7c5cff']
  }
];

export const workflow = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Basics', icon: Wand2 },
  { label: 'Theme', icon: Palette },
  { label: 'Modules', icon: Sparkles },
  { label: 'Preview', icon: Eye },
  { label: 'Create', icon: PackageCheck }
];

export function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function hostingSiteIdFor(value: string) {
  const safeName = slugify(value) || 'app';
  return `npf-${safeName}`.slice(0, 30).replace(/-+$/g, '') || 'npf-app';
}

export function sourceLabel(source: string) {
  if (source === 'repairsync-sms') return 'RepairSync';
  if (source === 'admin-modules') return 'Admin';
  if (source === 'clickdin') return 'Clickdin';
  return source;
}

export function compactOutput(value: string) {
  return value
    .split('\n')
    .filter((line) => line.trim() && !line.includes('adding:'))
    .slice(-5)
    .join('\n');
}
