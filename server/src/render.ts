import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const JAR = fileURLToPath(new URL('../../tools/plantuml.jar', import.meta.url));
const TIMEOUT_MS = Number(process.env.RENDER_TIMEOUT_MS) || 30_000;
const MAX_HEAP = process.env.RENDER_MAX_HEAP;

/** Runs at most `max` tasks at once; the rest wait their turn. */
export function limiter(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try { return await task(); }
    finally {
      // Hand the slot straight to the next in line, or free it.
      const next = waiting.shift();
      if (next) next(); else active--;
    }
  };
}

// Every render is its own Java process, so this bounds memory use.
const inTurn = limiter(Number(process.env.RENDER_CONCURRENCY) || 2);

export class RenderError extends Error {}

/** Keep only the first @start...@end block, adding one if the source has none. */
export function normalizeSource(source: string): string {
  const text = source.replace(/^\s*```[a-z]*\s*$/gim, '').trim();
  const block = text.match(/@start(\w+)[\s\S]*?@end\1/);
  return allowMixing(block ? block[0] : `@startuml\n${text}\n@enduml`);
}

/** PlantUML refuses classes or objects next to components etc. unless told to allow it. */
function allowMixing(source: string): string {
  const classes = /^\s*(abstract\s+)?(class|object)\s/m;
  const others = /^\s*(component|actor|usecase|database|node|queue|cloud)\s/m;
  if (!classes.test(source) || !others.test(source) || /^\s*allowmixing/m.test(source)) return source;
  return source.replace(/^(@startuml.*)$/m, '$1\nallowmixing');
}

function run(source: string, format: 'svg' | 'png'): Promise<Buffer> {
  return inTurn(() => new Promise((resolve, reject) => {
    // SANDBOX blocks file and network access from AI- or user-written source.
    const child = spawn('java', [
      // Short-lived process: favour a fast start over peak speed.
      '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', ...(MAX_HEAP ? [`-Xmx${MAX_HEAP}`] : []),
      '-Djava.awt.headless=true', '-DPLANTUML_SECURITY_PROFILE=SANDBOX', '-DPLANTUML_LIMIT_SIZE=16384',
      '-jar', JAR, `-t${format}`, '-pipe', '-charset', 'UTF-8',
    ], { env: { ...process.env, PLANTUML_SECURITY_PROFILE: 'SANDBOX', GROQ_API_KEY: '', APP_PASSWORD: '' } });
    const out: Buffer[] = [];
    let err = '';
    const timer = setTimeout(() => { child.kill(); reject(new RenderError('Rendering timed out')); }, TIMEOUT_MS);
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => (err += d));
    child.stdin.on('error', () => {});
    child.on('error', (e) => { clearTimeout(timer); reject(new Error(`Could not start Java: ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new RenderError(err.trim() || `PlantUML exited with code ${code}`));
    });
    child.stdin.end(source, 'utf8');
  }));
}

export const renderSvg = async (source: string) => (await run(normalizeSource(source), 'svg')).toString('utf8');
export const renderPng = (source: string) => run(normalizeSource(source), 'png');

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function svgLabels(svg: string): string[] {
  return [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((m) =>
    m[1]!
      .replace(/<[^>]+>/g, '')
      .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)))
      .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITIES[e]!),
  );
}
