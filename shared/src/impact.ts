import { DIAGRAM_TYPES } from './diagrams.ts';
import type { SystemModel } from './model.ts';

/** Ids of elements that were added, removed or changed, or whose connections changed. */
export function changedElements(before: SystemModel, after: SystemModel): Set<string> {
  const changed = new Set<string>();
  const signature = (model: SystemModel) => {
    const parts = new Map<string, string[]>();
    const add = (id: string, value: unknown) => {
      const list = parts.get(id) ?? [];
      list.push(JSON.stringify(value));
      parts.set(id, list);
    };
    for (const e of model.elements) add(e.id, e);
    for (const r of model.relationships) { add(r.from, r); add(r.to, r); }
    for (const f of model.flows) for (const s of f.steps) { add(s.from, s); add(s.to, s); }
    for (const m of model.stateMachines) add(m.subjectId, m);
    return new Map([...parts].map(([id, list]) => [id, list.sort().join('|')]));
  };
  const a = signature(before);
  const b = signature(after);
  for (const id of new Set([...a.keys(), ...b.keys()])) if (a.get(id) !== b.get(id)) changed.add(id);
  return changed;
}

/** Diagram type ids that a model change makes out of date. */
export function affectedDiagrams(
  before: SystemModel,
  after: SystemModel,
  shown: Record<string, string[]>,
): string[] {
  const changed = changedElements(before, after);
  const kinds = new Set(after.elements.filter((e) => changed.has(e.id)).map((e) => e.kind));
  return DIAGRAM_TYPES.filter(
    (d) => shown[d.id]?.some((id) => changed.has(id)) || d.needs.some((kind) => kinds.has(kind)),
  ).map((d) => d.id);
}
