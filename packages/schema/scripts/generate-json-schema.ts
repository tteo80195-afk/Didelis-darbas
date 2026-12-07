import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectJsonSchema, SCHEMA_VERSION } from '../src/index.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'json', `project.v${SCHEMA_VERSION}.schema.json`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(projectJsonSchema(), null, 2) + '\n');
console.log(`wrote ${out}`);
