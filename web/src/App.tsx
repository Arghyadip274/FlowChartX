import { useState } from 'react';
import type { Project } from '@fcx/shared';
import { DescribeForm } from './DescribeForm.tsx';
import { Workspace } from './Workspace.tsx';

export function App() {
  const [project, setProject] = useState<Project>();
  return project
    ? <Workspace key={project.id} initial={project} onClose={() => setProject(undefined)} />
    : <DescribeForm onOpen={setProject} />;
}
