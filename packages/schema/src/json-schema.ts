import { z } from 'zod';
import { Project } from './project.ts';
import { SCHEMA_VERSION } from './version.ts';

/** JSON Schema (draft 2020-12) for the project document, for non-TypeScript consumers. */
export function projectJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(Project, { target: 'draft-2020-12', io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  return {
    ...schema,
    $id: `https://house-configurator.dev/schema/project.v${SCHEMA_VERSION}.json`,
    title: 'House Configurator Project',
    description: 'A project stores only user decisions (parameters and catalog references). Geometry, quantities and images are always derived.',
  };
}
