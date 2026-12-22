// Creates an offline demo project from the test fixtures (no API key needed).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DIAGRAM_TYPES, findElements, type ModelElement, type Project } from '../shared/src/index.ts';
import { renderSvg, svgLabels } from '../server/src/render.ts';
import { createStore } from '../server/src/store.ts';

const el = (id: string, name: string, kind: ModelElement['kind']): ModelElement => ({ id, name, kind, description: `${name} (demo)` });
const project: Project = {
  id: '00000000-0000-4000-8000-000000000001',
  description: 'Offline demo',
  createdAt: new Date().toISOString(),
  modelVersion: 1,
  model: {
    title: 'Demo: food delivery', domain: 'food delivery', summary: 'Hand-written sample.',
    elements: [
      el('customer', 'Customer', 'actor'), el('order', 'Order', 'class'), el('os', 'Order Service', 'component'),
      el('ps', 'Payment Service', 'component'), el('db', 'Order Database', 'database'), el('app', 'Mobile App', 'component'),
    ],
    relationships: [], flows: [], stateMachines: [],
  },
  diagrams: {},
};
for (const type of DIAGRAM_TYPES) {
  const source = (await readFile(new URL(`../server/test/fixtures/${type.id}.puml`, import.meta.url), 'utf8')).trim();
  const svg = await renderSvg(source);
  project.diagrams[type.id] = { status: 'ready', source, svg, elementIds: findElements(svgLabels(svg), project.model.elements) };
}
await createStore(fileURLToPath(new URL('../data', import.meta.url))).save(project);
console.log('Demo project saved.');
