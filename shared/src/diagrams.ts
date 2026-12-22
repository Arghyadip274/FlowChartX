import type { ModelElement } from './model.ts';

type Kind = ModelElement['kind'];

export interface DiagramType {
  id: string;
  title: string;
  group: 'Structure' | 'Behavior' | 'Interaction';
  /** Set when PlantUML has no native form for this UML diagram. */
  approximation?: string;
  /** Element kinds the diagram is mainly about. Adding one of these makes the diagram stale. */
  needs: Kind[];
  /** Element kinds sent to the AI for this diagram; all kinds when unset. */
  shows?: Kind[];
  guidance: string;
}

const RUNTIME: Kind[] = ['actor', 'component', 'database', 'queue', 'external'];
const INTERACTING: Kind[] = [...RUNTIME, 'interface'];

export const DIAGRAM_TYPES: DiagramType[] = [
  { id: 'class', title: 'Class', group: 'Structure', needs: ['class', 'interface'],
    shows: ['class', 'interface', 'package'],
    guidance: 'Domain classes and interfaces with members, visibility, multiplicities and relationships. Declare as: class "Name" as id { with one member per line, or interface "Name" as id. No components, actors or use cases.' },
  { id: 'object', title: 'Object', group: 'Structure', needs: ['class'],
    shows: ['class', 'interface'],
    guidance: 'A realistic runtime snapshot using: object "sampleName : Class Name" as id, with field values and links.' },
  { id: 'component', title: 'Component', group: 'Structure', needs: ['component', 'interface', 'database', 'queue', 'external'],
    shows: [...INTERACTING, 'package'],
    guidance: 'Components, databases, queues and external systems with provided/required interfaces and labelled dependencies. Declare only with: component "Name" as id, interface "Name" as id, database "Name" as id, queue "Name" as id, actor "Name" as id, package "Name" as id {. Never use the class keyword, member lists or bodies on interfaces.' },
  { id: 'deployment', title: 'Deployment', group: 'Structure', needs: ['node', 'component', 'database', 'queue'],
    shows: ['node', 'component', 'database', 'queue', 'external'],
    guidance: 'node, cloud and database containers holding artifacts and components, with protocol-labelled connections.' },
  { id: 'package', title: 'Package', group: 'Structure', needs: ['package'],
    guidance: 'Packages or layers, their main contents, and dependencies between packages.' },
  { id: 'composite-structure', title: 'Composite Structure', group: 'Structure', needs: ['component'],
    approximation: 'Drawn as a component with nested parts and ports.',
    shows: ['component', 'interface'],
    guidance: 'Pick the one or two most important components. Show internal parts nested inside: component "Name" as id { port p1; component "Part" as part1 }, wired with connectors.' },
  { id: 'profile', title: 'Profile', group: 'Structure', needs: ['component', 'database', 'queue'],
    approximation: 'Drawn as classes with stereotypes.',
    shows: ['component', 'database', 'queue', 'external', 'node'],
    guidance: 'A UML profile for this domain: metaclasses as class "Component" <<metaclass>>, stereotypes as class "Name" <<stereotype>> with tagged values, extension arrows from stereotype to metaclass, and a note listing which elements apply each stereotype.' },
  { id: 'use-case', title: 'Use Case', group: 'Behavior', needs: ['actor', 'usecase', 'external'],
    shows: ['actor', 'usecase', 'external'],
    guidance: 'Actors outside a system rectangle, use cases as usecase "Name" as id, with include/extend where justified.' },
  { id: 'activity', title: 'Activity', group: 'Behavior', needs: ['actor', 'usecase'],
    shows: ['actor', 'usecase', 'component', 'external'],
    guidance: 'The most important business process, using the new activity syntax (start, :action;, if/else, fork, swimlanes |Name|, stop).' },
  { id: 'state-machine', title: 'State Machine', group: 'Behavior', needs: ['class'],
    shows: ['class', 'actor'],
    guidance: 'Lifecycle from the model state machines: [*], states, transitions with triggers. Name the subject element in a title.' },
  { id: 'sequence', title: 'Sequence', group: 'Interaction', needs: RUNTIME,
    shows: INTERACTING,
    guidance: 'The most important flow: participant/actor/database declarations as "Name" as id, ordered messages, activation, alt/opt blocks.' },
  { id: 'communication', title: 'Communication', group: 'Interaction', needs: RUNTIME,
    approximation: 'Drawn as linked objects with numbered messages.',
    shows: INTERACTING,
    guidance: 'Use object "Name" as id for participants and links labelled with numbered messages ("1: placeOrder()\\n4: confirm()"). Do not use sequence syntax.' },
  { id: 'timing', title: 'Timing', group: 'Interaction', needs: RUNTIME,
    shows: INTERACTING,
    guidance: 'PlantUML timing syntax only: concise "Name" as id or robust "Name" as id, then @0, @100 time points with "id is State". At most 5 lifelines.' },
  { id: 'interaction-overview', title: 'Interaction Overview', group: 'Interaction', needs: ['actor', 'usecase'],
    approximation: 'Drawn as an activity diagram with "ref" steps.',
    shows: ['actor', 'usecase', 'component', 'external'],
    guidance: 'New activity syntax where each action is :ref: <flow name>\\n<participant names>; connected by decisions and forks.' },
];

export const diagramType = (id: string) => DIAGRAM_TYPES.find((d) => d.id === id);
