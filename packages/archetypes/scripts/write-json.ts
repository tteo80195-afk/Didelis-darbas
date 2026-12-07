/** Writes the default instance of every archetype to data/<id>.json (checked in; the snapshot test compares). */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateProject } from '@hc/schema';
import { ARCHETYPES } from '../src/index.ts';

for (const [id, a] of Object.entries(ARCHETYPES)) {
  const res = validateProject(a.build());
  if (!res.ok) {
    console.error(`${id}: invalid project`, res.issues);
    process.exit(1);
  }
  const path = fileURLToPath(new URL(`../data/${id}.json`, import.meta.url));
  writeFileSync(path, JSON.stringify(res.project, null, 2) + '\n');
  console.log(`wrote ${path}`);
}
