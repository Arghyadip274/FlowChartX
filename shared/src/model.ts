import { z } from 'zod';

export const ELEMENT_KINDS = [
  'actor', 'component', 'interface', 'class', 'database', 'queue', 'external', 'node', 'package', 'usecase',
] as const;

const Element = z.object({
  id: z.string().describe('unique snake_case identifier'),
  name: z.string().describe('unique human readable display name'),
  kind: z.enum(ELEMENT_KINDS),
  description: z.string(),
  parentId: z.string().nullish().describe('id of the containing package, node or component'),
  members: z.array(z.string()).nullish().describe('attributes and operations, for classes and interfaces'),
});

const Relationship = z.object({
  from: z.string(),
  to: z.string(),
  type: z.enum(['uses', 'depends', 'implements', 'extends', 'contains', 'composes', 'aggregates', 'associates', 'deploys', 'communicates', 'includes']),
  label: z.string().nullish(),
});

const Flow = z.object({
  id: z.string(),
  name: z.string(),
  steps: z.array(z.object({ from: z.string(), to: z.string(), message: z.string() })),
});

const StateMachine = z.object({
  id: z.string(),
  subjectId: z.string().describe('id of the element whose lifecycle this describes'),
  states: z.array(z.string()),
  transitions: z.array(z.object({ from: z.string(), to: z.string(), trigger: z.string() })),
});

export const SystemModel = z.object({
  title: z.string(),
  domain: z.string(),
  summary: z.string(),
  elements: z.array(Element),
  relationships: z.array(Relationship),
  flows: z.array(Flow),
  stateMachines: z.array(StateMachine),
});

export type SystemModel = z.infer<typeof SystemModel>;
export type ModelElement = SystemModel['elements'][number];

/** Problems a schema cannot express: duplicate ids/names and dangling references. */
export function modelProblems(model: SystemModel): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const e of model.elements) {
    const name = e.name.trim().toLowerCase();
    if (ids.has(e.id)) problems.push(`duplicate element id "${e.id}"`);
    if (names.has(name)) problems.push(`duplicate element name "${e.name}"`);
    ids.add(e.id);
    names.add(name);
  }
  if (!ids.size) problems.push('the model has no elements');
  const check = (id: string, where: string) => {
    if (!ids.has(id)) problems.push(`${where} refers to unknown element id "${id}"`);
  };
  for (const e of model.elements) if (e.parentId) check(e.parentId, `parentId of "${e.id}"`);
  for (const r of model.relationships) { check(r.from, 'a relationship'); check(r.to, 'a relationship'); }
  for (const f of model.flows) for (const s of f.steps) { check(s.from, `flow "${f.name}"`); check(s.to, `flow "${f.name}"`); }
  for (const m of model.stateMachines) check(m.subjectId, `state machine "${m.id}"`);
  return problems;
}
