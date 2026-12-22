import type { SystemModel } from './model.ts';

export interface Diagram {
  status: 'ready' | 'stale' | 'failed';
  source: string;
  svg: string;
  elementIds: string[];
  error?: string;
}

export interface Project {
  id: string;
  description: string;
  createdAt: string;
  modelVersion: number;
  model: SystemModel;
  diagrams: Record<string, Diagram>;
}

export interface ProjectSummary { id: string; title: string; createdAt: string }
