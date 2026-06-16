import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';

export interface ManifestEntry {
  path: string;
  bytes: number;
  sha256: string;
  modifiedMs: number;
}

export interface Manifest {
  root: string;
  generatedAt: string;
  count: number;
  totalBytes: number;
  entries: ManifestEntry[];
}

export interface BuildOptions {
  extensions?: string[];
  ignore?: string[];
  now?: () => Date;
}

export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg'];

function extensionSet(values?: string[]): Set<string> {
  const source = values && values.length > 0 ? values : IMAGE_EXTENSIONS;
  return new Set(
    source.map((value) => {
      const lower = value.toLowerCase();
      return lower.startsWith('.') ? lower : `.${lower}`;
    }),
  );
}

function slash(value: string): string {
  return value.split(sep).join('/');
}

function ignored(relPath: string, patterns: Set<string>): boolean {
  if (patterns.size === 0) return false;
  return relPath.split('/').some((part) => patterns.has(part));
}

export async function collectImages(root: string, options: BuildOptions = {}): Promise<string[]> {
  const absoluteRoot = resolve(root);
  const allowed = extensionSet(options.extensions);
  const ignoredNames = new Set(options.ignore ?? []);
  const found: string[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      const rel = slash(relative(absoluteRoot, full));
      if (ignored(rel, ignoredNames)) continue;
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile() && allowed.has(extname(entry.name).toLowerCase())) {
        found.push(rel);
      }
    }
  }

  await walk(absoluteRoot);
  return found.sort((a, b) => a.localeCompare(b));
}

export async function hashFile(path: string): Promise<{ sha256: string; bytes: number; modifiedMs: number }> {
  const [data, info] = await Promise.all([readFile(path), stat(path)]);
  return {
    sha256: createHash('sha256').update(data).digest('hex'),
    bytes: data.byteLength,
    modifiedMs: Math.trunc(info.mtimeMs),
  };
}

export async function buildManifest(root: string, options: BuildOptions = {}): Promise<Manifest> {
  const absoluteRoot = resolve(root);
  const files = await collectImages(absoluteRoot, options);
  const entries = await Promise.all(
    files.map(async (file) => {
      const digest = await hashFile(join(absoluteRoot, file));
      return { path: file, ...digest };
    }),
  );
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  const now = options.now ? options.now() : new Date();
  return {
    root: slash(relative(process.cwd(), absoluteRoot) || '.'),
    generatedAt: now.toISOString(),
    count: entries.length,
    totalBytes,
    entries,
  };
}

export async function writeManifest(manifest: Manifest, outPath: string, compact = false): Promise<void> {
  const payload = JSON.stringify(manifest, null, compact ? 0 : 2) + '\n';
  await writeFile(outPath, payload, 'utf8');
}
