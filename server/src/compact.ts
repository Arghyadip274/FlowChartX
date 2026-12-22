import type { DiagramType, SystemModel } from '@fcx/shared';
import { tidyModel } from './patch.ts';

/** The model as short text lines: far fewer tokens than JSON. */
export function compactModel(model: SystemModel): string {
  return [
    `${model.title} (${model.domain}): ${model.summary}`,
    'ELEMENTS id | name | kind | parent | members',
    ...model.elements.map((e) =>
      [e.id, e.name, e.kind, e.parentId ?? '', (e.members ?? []).join('; ')].join(' | ').replace(/( \| )+$/, '')),
    'RELATIONSHIPS from type to : label',
    ...model.relationships.map((r) => `${r.from} ${r.type} ${r.to}${r.label ? ` : ${r.label}` : ''}`),
    'FLOWS',
    ...model.flows.map((f) => `${f.id} "${f.name}": ${f.steps.map((s) => `${s.from}>${s.to} ${s.message}`).join(', ')}`),
    'STATE MACHINES',
    ...model.stateMachines.map((m) =>
      `${m.id} of ${m.subjectId}: ${m.states.join(', ')}. ${m.transitions.map((t) => `${t.from}>${t.to} on ${t.trigger}`).join(', ')}`),
  ].join('\n');
}

/** The part of the model one diagram is about, which keeps the AI from mixing in other things. */
export function viewOf(model: SystemModel, type: DiagramType): SystemModel {
  if (!type.shows) return model;
  const flows = type.group === 'Structure' ? [] : model.flows;
  const stateMachines = type.id === 'state-machine' ? model.stateMachines : [];
  // Participants of flows and subjects of state machines are needed whatever their kind.
  const extra = new Set([
    ...(type.group === 'Interaction' ? flows.flatMap((f) => f.steps.flatMap((s) => [s.from, s.to])) : []),
    ...stateMachines.map((m) => m.subjectId),
  ]);
  const elements = model.elements.filter((e) => type.shows!.includes(e.kind) || extra.has(e.id));
  return tidyModel({ ...model, elements, flows, stateMachines });
}
