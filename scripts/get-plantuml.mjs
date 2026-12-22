import { writeFile, mkdir, access, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const jar = fileURLToPath(new URL('tools/plantuml.jar', root));
await mkdir(new URL('tools/', root), { recursive: true });
try { await access(jar); console.log('plantuml.jar already present'); }
catch {
  const res = await fetch('https://github.com/plantuml/plantuml/releases/latest/download/plantuml.jar');
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  await writeFile(jar, Buffer.from(await res.arrayBuffer()));
  console.log('downloaded', jar);
}
const env = fileURLToPath(new URL('.env', root));
try { await access(env); }
catch { await copyFile(new URL('.env.example', root), env); console.log('created .env - add your GROQ_API_KEY'); }
