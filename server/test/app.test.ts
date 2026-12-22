import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DIAGRAM_TYPES, SystemModel, affectedDiagrams, diagramType, findElements, modelProblems, type Project,
} from '@fcx/shared';
import { extractModel, generateDiagram } from '../src/generate.ts';
import express from 'express';
import { checkAccess, requirePassword } from '../src/access.ts';
import { compactModel, viewOf } from '../src/compact.ts';
import { groqLlm, strictSchema, type Llm } from '../src/llm.ts';
import { ModelPatch, applyPatch } from '../src/patch.ts';
import { RenderError, limiter, normalizeSource, renderSvg, svgLabels } from '../src/render.ts';
import { createStore } from '../src/store.ts';

const el = (id: string, name: string, kind: SystemModel['elements'][number]['kind'] = 'component') =>
  ({ id, name, kind, description: '' });

const model: SystemModel = {
  title: 'Food delivery', domain: 'food', summary: '',
  elements: [el('order', 'Order', 'class'), el('os', 'Order Service'), el('ps', 'Payment Service')],
  relationships: [{ from: 'os', to: 'ps', type: 'uses' }],
  flows: [], stateMachines: [],
};

const replies = (...list: unknown[]) => {
  const prompts: string[] = [];
  const llm: Llm = { async json(_s, prompt) { prompts.push(prompt); return JSON.stringify(list.shift()); } };
  return { llm, prompts };
};

describe('model', () => {
  it('accepts a valid model and reports dangling references and duplicates', () => {
    expect(modelProblems(SystemModel.parse(model))).toEqual([]);
    const bad = { ...model, elements: [...model.elements, el('x', 'order')], relationships: [{ from: 'os', to: 'nope', type: 'uses' as const }] };
    expect(modelProblems(bad)).toHaveLength(2);
  });

  it('retries extraction until the model is valid', async () => {
    const { llm, prompts } = replies({ title: 'x' }, model);
    expect(await extractModel(llm, 'food app')).toEqual(model);
    expect(prompts[1]).toContain('rejected');
  });
});

describe('element index', () => {
  it('prefers the longest name and respects word boundaries', () => {
    expect(findElements(['Order Service'], model.elements)).toEqual(['os']);
    expect(findElements(['o1 : Order', 'Orders'], model.elements)).toEqual(['order']);
  });

  it('marks diagrams stale when what they show changes', () => {
    const after = { ...model, relationships: [] };
    expect(affectedDiagrams(model, model, { sequence: ['os'] })).toEqual([]);
    expect(affectedDiagrams(model, after, { activity: ['ps'] })).toContain('activity');
  });
});

describe('repair loop', () => {
  const type = diagramType('component')!;

  it('sends the render error back and succeeds', async () => {
    const { llm, prompts } = replies({ source: 'bad' }, { source: 'good' });
    const result = await generateDiagram(llm, model, type, async (s) => {
      if (s.includes('bad')) throw new RenderError('line 1 syntax');
      return '<svg><text x="1">Order Service</text></svg>';
    });
    expect(result).toMatchObject({ status: 'ready', elementIds: ['os'] });
    expect(prompts[1]).toContain('line 1 syntax');
  });

  it('gives up after two retries', async () => {
    const { llm, prompts } = replies({ source: 'a' }, { source: 'b' }, { source: 'c' });
    const result = await generateDiagram(llm, model, type, async () => { throw new RenderError('nope'); });
    expect(result.status).toBe('failed');
    expect(prompts).toHaveLength(3);
  });
});

describe('store', () => {
  it('keeps parallel updates and rejects path-like ids', async () => {
    const store = createStore(await mkdtemp(join(tmpdir(), 'fcx-')));
    const project: Project = { id: crypto.randomUUID(), description: '', createdAt: '', modelVersion: 1, model, diagrams: {} };
    await store.save(project);
    await Promise.all([1, 2, 3].map(() => store.update(project.id, (p) => { p.modelVersion++; })));
    expect((await store.get(project.id)).modelVersion).toBe(4);
    await expect(store.get('../../package')).rejects.toThrow('not found');
  });
});

describe('PlantUML', () => {
  it('wraps bare source and strips code fences', () => {
    expect(normalizeSource('```plantuml\n@startuml\nA->B\n@enduml\n```')).toBe('@startuml\nA->B\n@enduml');
    expect(normalizeSource('A->B')).toBe('@startuml\nA->B\n@enduml');
  });

  it.each(DIAGRAM_TYPES.map((d) => d.id))('renders the %s fixture', async (id) => {
    const source = await readFile(new URL(`./fixtures/${id}.puml`, import.meta.url), 'utf8');
    const svg = await renderSvg(source);
    expect(svgLabels(svg).length).toBeGreaterThan(0);
  });

  it('reports syntax errors', async () => {
    await expect(renderSvg('this is ??? not uml')).rejects.toBeInstanceOf(RenderError);
  });

  it('cannot include local files', async () => {
    const file = join(process.cwd(), 'package.json').replaceAll('\\', '/');
    const result = await renderSvg(`@startuml\n!include ${file}\n@enduml`).then((s) => s, (e: Error) => e.message);
    expect(result).not.toContain('workspaces');
  });
});

describe('model edits', () => {
  const empty = {
    upsertElements: [], removeElementIds: [], addRelationships: [], removeRelationships: [],
    upsertFlows: [], removeFlowIds: [], upsertStateMachines: [], removeStateMachineIds: [],
  };

  it('adds elements and removes their references with them', () => {
    const next = applyPatch(model, { ...empty, upsertElements: [el('gw', 'Gateway')], removeElementIds: ['ps'] });
    expect(next.elements.map((e) => e.id)).toEqual(['order', 'os', 'gw']);
    expect(next.relationships).toEqual([]);
  });

  it('writes the model compactly', () => {
    expect(compactModel(model)).toContain('os uses ps');
    expect(compactModel(model).length).toBeLessThan(JSON.stringify(model).length);
  });
});

describe('Groq client', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const schema = { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a'] };

  it('makes schemas strict', () => {
    expect(strictSchema(schema)).toMatchObject({
      required: ['a', 'b'], additionalProperties: false,
      properties: { b: { anyOf: [{ type: 'string' }, { type: 'null' }] } },
    });
  });

  it('waits as told on a rate limit, then succeeds', async () => {
    vi.stubEnv('GROQ_API_KEY', 'test');
    const responses = [
      new Response('{}', { status: 429, headers: { 'retry-after': '7' } }),
      Response.json({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] }),
    ];
    vi.stubGlobal('fetch', async () => responses.shift());
    const waits: number[] = [];
    const llm = groqLlm(async (ms) => { waits.push(ms); });
    expect(await llm.json('s', 'p', schema, 2000)).toBe('{}');
    expect(waits).toEqual([7000]);
  });

  it('refuses a request that cannot fit the token limit', async () => {
    vi.stubEnv('GROQ_API_KEY', 'test');
    await expect(groqLlm().json('s', 'x'.repeat(40_000), schema, 2000)).rejects.toThrow('too large');
  });
});

describe('schemas sent to Groq', () => {
  // Groq rejects an anyOf in which more than one branch accepts null.
  const overlaps = (node: any): number => {
    if (!node || typeof node !== 'object') return 0;
    const nulls = (b: any): boolean => [b.type].flat().includes('null') || !!b.anyOf?.some(nulls);
    const here = node.anyOf && node.anyOf.filter(nulls).length > 1 ? 1 : 0;
    return Object.values(node).reduce<number>((sum, child) => sum + overlaps(child), here);
  };

  it.each([['model', SystemModel], ['patch', ModelPatch]])('%s has no overlapping null branches', (_name, schema) => {
    expect(overlaps(strictSchema(z.toJSONSchema(schema)))).toBe(0);
  });
});

describe('diagram views', () => {
  it('sends each diagram only its own kinds', () => {
    const view = viewOf(model, diagramType('component')!);
    expect(view.elements.map((e) => e.id)).toEqual(['os', 'ps']);
    expect(viewOf(model, diagramType('class')!).relationships).toEqual([]);
  });

  it('renders classes mixed with components', async () => {
    await expect(renderSvg('class "Order" as o\ncomponent "Order Service" as os\nos --> o')).resolves.toContain('<svg');
  });
});

describe('hosting', () => {
  it('refuses to start on a network without a long password', () => {
    expect(() => checkAccess('127.0.0.1', undefined)).not.toThrow();
    expect(() => checkAccess('0.0.0.0', undefined)).toThrow('APP_PASSWORD');
    expect(() => checkAccess('0.0.0.0', 'short')).toThrow('APP_PASSWORD');
    expect(() => checkAccess('0.0.0.0', 'long enough value')).not.toThrow();
  });

  it('lets in only the right password', async () => {
    const app = express().use(requirePassword('correct:horse é', 0)).get('/', (_req, res) => { res.send('in'); });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    const status = async (value?: string) =>
      (await fetch(url, value === undefined ? {} : { headers: { Authorization: `Basic ${Buffer.from(value).toString('base64')}` } })).status;
    expect(await status()).toBe(401);
    expect(await status('me:wrong')).toBe(401);
    expect(await status('')).toBe(401);
    expect(await status('me:correct:horse é')).toBe(200);
    server.close();
  });

  it('runs a limited number of tasks at once, even after failures', async () => {
    const run = limiter(2);
    let active = 0;
    let peak = 0;
    const results = await Promise.allSettled([1, 2, 3, 4, 5, 6].map((n) => run(async () => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      if (n % 2) throw new Error('x');
      return n;
    })));
    expect(peak).toBe(2);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
  });
});
