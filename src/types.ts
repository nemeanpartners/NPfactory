export type ModuleDefinition = {
  id: string;
  name: string;
  sourceApp: string;
  category: string;
  summary: string;
  files: string[];
  serverFiles?: string[];
  firebase?: string[];
  dependencies?: string[];
  notes: string;
};

export type Recipe = {
  id: string;
  name: string;
  description: string;
  modules: string[];
};

export type ThemeChoice = {
  id: string;
  name: string;
  description: string;
  swatches: string[];
};

export type LocalResponse = {
  ok: boolean;
  output?: string;
  url?: string;
  deployment?: {
    siteId: string;
    hostingUrl: string;
    launchUrl: string;
  };
  registration?: {
    projectId: string;
    databaseId: string;
    docId: string;
    token: string;
  };
};

export type AgentMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type BusyAction = 'idle' | 'create' | 'zip' | 'preview' | 'open' | 'createZip' | 'deploy';
