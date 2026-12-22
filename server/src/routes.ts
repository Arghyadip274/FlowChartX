import { randomUUID } from 'node:crypto';
import { Router, type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { affectedDiagrams, diagramType, findElements, type Project } from '@fcx/shared';
import { extractModel, generateDiagram, reviseModel } from './generate.ts';
import { DEFAULT_MODEL, LlmError, type Llm } from './llm.ts';
import { RenderError, normalizeSource, renderPng, renderSvg, svgLabels } from './render.ts';
import { NotFoundError, type Store } from './store.ts';

const text = (max: number) => z.string().trim().min(1).max(max);
const Describe = z.object({ description: text(8000) });
const Instruct = z.object({ instruction: text(4000) });
const Source = z.object({ source: text(100_000) });

export function createRoutes(store: Store, llm: Llm) {
  const router = Router();
  const typeOf = (id: string) => {
    const type = diagramType(id);
    if (!type) throw new NotFoundError('Unknown diagram type');
    return type;
  };

  router.get('/health', (_req, res) => {
    res.json({ hasKey: !!process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || DEFAULT_MODEL });
  });

  router.get('/projects', async (_req, res) => { res.json(await store.list()); });

  router.post('/projects', async (req, res) => {
    const { description } = Describe.parse(req.body);
    const project: Project = {
      id: randomUUID(),
      description,
      createdAt: new Date().toISOString(),
      modelVersion: 1,
      model: await extractModel(llm, description),
      diagrams: {},
    };
    await store.save(project);
    res.status(201).json(project);
  });

  router.get('/projects/:id', async (req, res) => { res.json(await store.get(req.params.id)); });

  router.post('/projects/:id/diagrams/:type/generate', async (req, res) => {
    const type = typeOf(req.params.type);
    const before = await store.get(req.params.id);
    const diagram = await generateDiagram(llm, before.model, type);
    res.json(await store.update(before.id, (p) => {
      // The model may have been edited while this diagram was being drawn.
      if (p.modelVersion !== before.modelVersion && diagram.status === 'ready') diagram.status = 'stale';
      p.diagrams[type.id] = diagram;
    }));
  });

  router.put('/projects/:id/diagrams/:type', async (req, res) => {
    const type = typeOf(req.params.type);
    const source = normalizeSource(Source.parse(req.body).source);
    const svg = await renderSvg(source);
    res.json(await store.update(req.params.id, (p) => {
      p.diagrams[type.id] = { status: 'ready', source, svg, elementIds: findElements(svgLabels(svg), p.model.elements) };
    }));
  });

  router.get('/projects/:id/diagrams/:type/png', async (req, res) => {
    const type = typeOf(req.params.type);
    const diagram = (await store.get(req.params.id)).diagrams[type.id];
    if (!diagram?.svg) throw new NotFoundError('Diagram has not been generated');
    res.attachment(`${type.id}.png`).send(await renderPng(diagram.source));
  });

  router.post('/render', async (req, res) => {
    res.json({ svg: await renderSvg(Source.parse(req.body).source) });
  });

  router.post('/projects/:id/instruct', async (req, res) => {
    const { instruction } = Instruct.parse(req.body);
    const before = await store.get(req.params.id);
    const model = await reviseModel(llm, before.model, instruction);
    res.json(await store.update(before.id, (p) => {
      if (p.modelVersion !== before.modelVersion) throw new LlmError('The model changed meanwhile. Try again.', 409);
      const shown = Object.fromEntries(Object.entries(p.diagrams).map(([id, d]) => [id, d.elementIds]));
      for (const id of affectedDiagrams(p.model, model, shown)) {
        const diagram = p.diagrams[id];
        if (diagram?.status === 'ready') diagram.status = 'stale';
      }
      p.model = model;
      p.modelVersion++;
    }));
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status =
      error instanceof z.ZodError ? 400
      : error instanceof NotFoundError ? 404
      : error instanceof RenderError ? 422
      : error instanceof LlmError ? error.status
      : (error.status ?? 500);
    if (status === 500) console.error(error);
    res.status(status).json({ error: error instanceof z.ZodError ? z.prettifyError(error) : error.message });
  };
  router.use(onError);
  return router;
}
