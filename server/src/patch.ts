import { z } from 'zod';
import { SystemModel } from '@fcx/shared';

const shape = SystemModel.shape;

/** A change to a model, so an edit does not have to resend the whole model. */
export const ModelPatch = z.object({
  upsertElements: shape.elements,
  removeElementIds: z.array(z.string()),
  addRelationships: shape.relationships,
  removeRelationships: z.array(z.object({ from: z.string(), to: z.string() })),
  upsertFlows: shape.flows,
  removeFlowIds: z.array(z.string()),
  upsertStateMachines: shape.stateMachines,
  removeStateMachineIds: z.array(z.string()),
});
export type ModelPatch = z.infer<typeof ModelPatch>;

function merge<T extends { id: string }>(old: T[], upsert: T[], remove: string[]): T[] {
  const byId = new Map(old.map((x) => [x.id, x]));
  for (const x of upsert) byId.set(x.id, x);
  for (const id of remove) byId.delete(id);
  return [...byId.values()];
}

/** Drop references to elements that do not exist, rather than spend a retry on them. */
export function tidyModel(model: SystemModel): SystemModel {
  const ids = new Set(model.elements.map((e) => e.id));
  return {
    ...model,
    elements: model.elements.map((e) => (e.parentId && !ids.has(e.parentId) ? { ...e, parentId: null } : e)),
    relationships: model.relationships.filter((r) => ids.has(r.from) && ids.has(r.to)),
    flows: model.flows
      .map((f) => ({ ...f, steps: f.steps.filter((s) => ids.has(s.from) && ids.has(s.to)) }))
      .filter((f) => f.steps.length),
    stateMachines: model.stateMachines.filter((m) => ids.has(m.subjectId)),
  };
}

export function applyPatch(model: SystemModel, patch: ModelPatch): SystemModel {
  // Keep the old description and members when an update leaves them blank.
  const old = new Map(model.elements.map((e) => [e.id, e]));
  const upserts = patch.upsertElements.map((e) => ({
    ...e,
    description: e.description || old.get(e.id)?.description || '',
    members: e.members ?? old.get(e.id)?.members,
  }));
  const same = (a: { from: string; to: string }, b: { from: string; to: string }) => a.from === b.from && a.to === b.to;
  return tidyModel({
    ...model,
    elements: merge(model.elements, upserts, patch.removeElementIds),
    relationships: [
      ...model.relationships.filter((r) => ![...patch.removeRelationships, ...patch.addRelationships].some((x) => same(x, r))),
      ...patch.addRelationships,
    ],
    flows: merge(model.flows, patch.upsertFlows, patch.removeFlowIds),
    stateMachines: merge(model.stateMachines, patch.upsertStateMachines, patch.removeStateMachineIds),
  });
}
