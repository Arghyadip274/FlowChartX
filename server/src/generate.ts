import { z } from 'zod';
import { SystemModel, findElements, modelProblems, type Diagram, type DiagramType } from '@fcx/shared';
import { compactModel, viewOf } from './compact.ts';
import { LlmError, type Llm } from './llm.ts';
import { ModelPatch, applyPatch, tidyModel } from './patch.ts';
import { RenderError, normalizeSource, renderSvg, svgLabels } from './render.ts';

const MAX_RETRIES = 2;
// Output budgets, small enough for an 8,000 tokens-per-minute limit.
const MODEL_TOKENS = 5500;
const PATCH_TOKENS = 3500;
const DIAGRAM_TOKENS = 3000;

const MODEL_SYSTEM = `You are a software architect. Produce a system model used to draw all 14 UML diagram types.
Include actors, components, interfaces, domain classes (with members), databases, queues, external systems, deployment nodes, packages and use cases.
Use 20 to 30 elements. Keep descriptions under 8 words and give at most 5 members per class. Element names must be unique, short, and must not reuse the same words for different kinds (for example "Order" the class and "Order Service" the component).
Every id used in parentId, relationships, flows and stateMachines must be an element id. Include at least two flows and one state machine.`;

const DIAGRAM_SYSTEM = `You write PlantUML for one UML diagram of the system model you are given.
Rules:
- Return a single @startuml ... @enduml block in "source".
- When you show a model element, label it with its exact "name", and use its "id" as the PlantUML alias.
- Do not invent elements that contradict the model. Keep the diagram readable (about 25 boxes at most).
- Put each statement on its own line; never write a { ... } block on one line.
- Never use !include, !import, !theme, URLs or hyperlinks.`;

const SourceReply = z.object({ source: z.string() });

/** Ask for JSON until it passes `check`, feeding the problems back. */
async function structured<T>(
  llm: Llm,
  system: string,
  prompt: string,
  schema: z.ZodType<T>,
  maxTokens: number,
  check: (value: T) => string[] = () => [],
): Promise<T> {
  const jsonSchema = z.toJSONSchema(schema) as object;
  let request = prompt;
  let problem = '';
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const reply = await llm.json(system, request, jsonSchema, maxTokens);
    try {
      const value = schema.parse(JSON.parse(reply));
      const problems = check(value);
      if (!problems.length) return value;
      problem = problems.slice(0, 10).join('; ');
    } catch (error) {
      problem = (error as Error).message.slice(0, 1500);
    }
    // A long previous answer would not fit in the token limit, so only short ones are sent back.
    const previous = reply.length < 4000 ? `\nPrevious answer:\n${reply}` : '';
    request = `${prompt}\n\nYour previous answer was rejected: ${problem}${previous}\nReturn a corrected answer.`;
  }
  throw new LlmError(`Groq kept returning an invalid answer: ${problem}`);
}

export const extractModel = (llm: Llm, description: string) =>
  structured(llm, MODEL_SYSTEM, `System description:\n${description}`, SystemModel, MODEL_TOKENS,
    (model) => modelProblems(tidyModel(model))).then(tidyModel);

const PATCH_SYSTEM = `You are a software architect editing a system model.
Return only what changes. upsertElements holds new elements and changed ones (complete entries); leave all other lists empty unless needed.
Keep existing ids and names. New element names must be unique. Connect new elements with relationships, and update the flows they take part in.`;

export async function reviseModel(llm: Llm, model: SystemModel, instruction: string): Promise<SystemModel> {
  const patch = await structured(
    llm,
    PATCH_SYSTEM,
    `Current model:\n${compactModel(model)}\n\nChange: ${instruction}`,
    ModelPatch,
    PATCH_TOKENS,
    (p) => modelProblems(applyPatch(model, p)),
  );
  return applyPatch(model, patch);
}

export async function generateDiagram(
  llm: Llm,
  model: SystemModel,
  type: DiagramType,
  render: (source: string) => Promise<string> = renderSvg,
): Promise<Diagram> {
  const prompt = `Diagram type: UML ${type.title} diagram.\n${type.guidance}\n\nSystem model:\n${compactModel(viewOf(model, type))}`;
  let request = prompt;
  let source = '';
  let error = '';
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const reply = await structured(llm, DIAGRAM_SYSTEM, request, SourceReply, DIAGRAM_TOKENS);
    source = normalizeSource(reply.source);
    try {
      const svg = await render(source);
      return { status: 'ready', source, svg, elementIds: findElements(svgLabels(svg), model.elements) };
    } catch (e) {
      if (!(e instanceof RenderError)) throw e;
      error = e.message;
      const at = Number(error.match(/line:? (\d+)/i)?.[1]);
      const bad = at ? `\nThe broken line is: ${source.split('\n')[at - 1]}` : '';
      request = `${prompt}\n\nThis PlantUML failed to render:\n${source}\n\nError:\n${error}${bad}\nReturn corrected source.`;
    }
  }
  return { status: 'failed', source, svg: '', elementIds: [], error };
}
