import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Project, ProjectSummary } from '@fcx/shared';

const ID = /^[0-9a-f-]{36}$/;

export class NotFoundError extends Error {}

export function createStore(dir: string) {
  const locks = new Map<string, Promise<unknown>>();
  const path = (id: string) => {
    if (!ID.test(id)) throw new NotFoundError('Project not found');
    return join(dir, `${id}.json`);
  };

  async function get(id: string): Promise<Project> {
    try {
      return JSON.parse(await readFile(path(id), 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError('Project not found');
      throw error;
    }
  }

  async function save(project: Project) {
    await mkdir(dir, { recursive: true });
    const target = path(project.id);
    await writeFile(`${target}.tmp`, JSON.stringify(project));
    await rename(`${target}.tmp`, target);
  }

  /** Serialised read-modify-write, so parallel requests do not overwrite each other. */
  function update(id: string, mutate: (project: Project) => void): Promise<Project> {
    const next = (locks.get(id) ?? Promise.resolve()).then(async () => {
      const project = await get(id);
      mutate(project);
      await save(project);
      return project;
    });
    locks.set(id, next.catch(() => {}));
    return next;
  }

  async function list(): Promise<ProjectSummary[]> {
    const files = await readdir(dir).catch(() => [] as string[]);
    const projects = await Promise.all(
      files.filter((f) => f.endsWith('.json')).map((f) => get(f.slice(0, -5)).catch(() => undefined)),
    );
    return projects
      .filter((p): p is Project => !!p)
      .map((p) => ({ id: p.id, title: p.model.title, createdAt: p.createdAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return { get, save, update, list };
}

export type Store = ReturnType<typeof createStore>;
