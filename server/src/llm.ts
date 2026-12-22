export interface Llm {
  /** Returns JSON text that should conform to the schema. */
  json(system: string, prompt: string, schema: object, maxTokens: number): Promise<string>;
}

export class LlmError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const URL_CHAT = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_RETRIES = 4;
/** Longer waits mean a daily quota is used up, so fail instead. */
const MAX_WAIT_S = 90;

type Node = Record<string, unknown>;

/** Zod writes "nullable" as either type: [x, 'null'] or an anyOf branch. */
const acceptsNull = (s: Node): boolean =>
  s.type === 'null' || (Array.isArray(s.type) && s.type.includes('null')) || !!(s.anyOf as Node[] | undefined)?.some(acceptsNull);

/** Groq strict mode needs every property required; optional ones become nullable. */
export function strictSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(strictSchema);
  if (!schema || typeof schema !== 'object') return schema;
  const node = Object.fromEntries(
    Object.entries(schema as Node).filter(([k]) => k !== '$schema').map(([k, v]) => [k, k === 'enum' ? v : strictSchema(v)]),
  );
  if (node.type === 'object' && node.properties) {
    const required = new Set((node.required as string[] | undefined) ?? []);
    const properties = node.properties as Node;
    for (const [key, value] of Object.entries(properties)) {
      if (!required.has(key) && !acceptsNull(value as Node)) properties[key] = { anyOf: [value, { type: 'null' }] };
    }
    node.required = Object.keys(properties);
    node.additionalProperties = false;
  }
  return node;
}

export function groqLlm(sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): Llm {
  // One request at a time, to stay inside free-tier rate limits.
  let queue: Promise<unknown> = Promise.resolve();

  async function call(system: string, prompt: string, schema: object, maxTokens: number): Promise<string> {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new LlmError('GROQ_API_KEY is not set. Add it to .env and restart the server.', 503);
    const strict = strictSchema(schema);

    // A request whose input plus reserved output exceeds the per-minute limit is always refused.
    const limit = Number(process.env.GROQ_TPM) || 8000;
    const inputEstimate = Math.ceil((system.length + prompt.length + JSON.stringify(strict).length) / 3.5);
    const budget = Math.min(maxTokens, limit - inputEstimate - 200);
    if (budget < 1000) {
      throw new LlmError(`This system is too large for your Groq limit of ${limit} tokens per minute. Shorten the description, or raise GROQ_TPM if your plan allows more.`, 413);
    }

    const body = JSON.stringify({
      model: process.env.GROQ_MODEL || DEFAULT_MODEL,
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
      response_format: { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema: strict } },
      reasoning_effort: 'low',
      max_completion_tokens: budget,
    });

    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(URL_CHAT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body,
          signal: AbortSignal.timeout(120_000),
        });
      } catch (error) {
        if (attempt < 2) { await sleep(3000); continue; }
        throw new LlmError(`Could not reach Groq: ${(error as Error).message}`);
      }
      const data = (await res.json().catch(() => ({}))) as {
        choices?: { finish_reason: string; message: { content?: string } }[];
        error?: { message?: string; code?: string };
      };
      if (res.ok) {
        const choice = data.choices?.[0];
        if (choice?.finish_reason === 'length') throw new LlmError('Groq cut the answer off at the token limit. Try a shorter description.');
        if (!choice?.message.content) throw new LlmError('Groq returned an empty response');
        return choice.message.content;
      }
      const wait = Number(res.headers.get('retry-after')) || 5 * 2 ** attempt;
      const retryable = res.status === 429 || res.status >= 500 || data.error?.code === 'json_validate_failed';
      if (retryable && attempt < MAX_RETRIES && wait <= MAX_WAIT_S) {
        await sleep(wait * 1000);
        continue;
      }
      if (res.status === 429) throw new LlmError('Groq rate limit reached (possibly the daily quota). Try again later.', 429);
      throw new LlmError(`Groq request failed (${res.status}): ${data.error?.message ?? res.statusText}`);
    }
  }

  return {
    json(system, prompt, schema, maxTokens) {
      const result = queue.then(() => call(system, prompt, schema, maxTokens));
      queue = result.catch(() => {});
      return result;
    },
  };
}
