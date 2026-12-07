/**
 * Project schema versioning. Every structural change to the project JSON bumps
 * SCHEMA_VERSION and adds a migration from the previous version, so old projects always open.
 */
export const SCHEMA_VERSION = 1;

export type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

/** migrations[n] upgrades a document from version n to n+1. */
export const migrations: Record<number, Migration> = {
  // Version 0 was the pre-release draft that stored `variant` instead of `variants`.
  0: (doc) => {
    const { variant, ...rest } = doc as { variant?: Record<string, unknown> } & Record<string, unknown>;
    if (!variant) return { ...rest, schemaVersion: 1 };
    const id = (variant.id as string | undefined) ?? 'A';
    return { ...rest, variants: [{ ...variant, id }], activeVariantId: id, schemaVersion: 1 };
  },
};

export class MigrationError extends Error {}

export function migrateProject(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new MigrationError('Project must be a JSON object');
  }
  let doc = { ...(input as Record<string, unknown>) };
  let version = typeof doc.schemaVersion === 'number' ? doc.schemaVersion : 0;
  if (version > SCHEMA_VERSION) {
    throw new MigrationError(`Project schemaVersion ${version} is newer than supported ${SCHEMA_VERSION}`);
  }
  while (version < SCHEMA_VERSION) {
    const step = migrations[version];
    if (!step) throw new MigrationError(`No migration from schemaVersion ${version}`);
    doc = step(doc);
    version += 1;
    doc.schemaVersion = version;
  }
  return doc;
}
