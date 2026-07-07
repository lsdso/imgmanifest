import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildManifest, collectImages } from '../src/manifest.ts';
import { runCli } from '../src/cli.ts';

async function fixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'imgmanifest-'));
  await mkdir(join(dir, 'nested'), { recursive: true });
  await writeFile(join(dir, 'logo.png'), Buffer.from('png-data'));
  await writeFile(join(dir, 'nested', 'hero.jpg'), Buffer.from('jpg-data'));
  await writeFile(join(dir, 'notes.txt'), 'ignore me');
  return dir;
}

test('collects image files recursively', async (t) => {
  const dir = await fixture();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = await collectImages(dir);
  assert.deepEqual(files, ['logo.png', 'nested/hero.jpg']);
});

test('builds a hashed manifest', async (t) => {
  const dir = await fixture();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const manifest = await buildManifest(dir, { now: () => new Date('2024-01-02T03:04:05Z') });
  assert.equal(manifest.count, 2);
  assert.equal(manifest.totalBytes, 16);
  assert.equal(manifest.generatedAt, '2024-01-02T03:04:05.000Z');
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['logo.png', 'nested/hero.jpg']);
  const expected = createHash('sha256').update(Buffer.from('png-data')).digest('hex');
  assert.equal(manifest.entries[0].sha256, expected);
});

test('honors extension and ignore filters', async (t) => {
  const dir = await fixture();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const none = await buildManifest(dir, { extensions: ['jpg'], ignore: ['nested'] });
  assert.equal(none.count, 0);
  const pngOnly = await buildManifest(dir, { extensions: ['png'] });
  assert.equal(pngOnly.count, 1);
  assert.equal(pngOnly.entries[0].path, 'logo.png');
});

test('cli writes a manifest', async (t) => {
  const dir = await fixture();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const out = join(dir, 'manifest.json');
  const lines: string[] = [];
  const code = await runCli([dir, '--out', out, '--compact'], {
    out: (line) => lines.push(line),
    err: (line) => lines.push(line),
  });
  assert.equal(code, 0);
  const written = JSON.parse(await readFile(out, 'utf8')) as { count: number; entries: Array<{ path: string }> };
  assert.equal(written.count, 2);
  assert.equal(written.entries[0].path, 'logo.png');
  assert.ok(lines[0].includes('wrote '));
  assert.ok(lines[0].includes('2 entries'));
});

test('cli rejects missing directory', async () => {
  const lines: string[] = [];
  const code = await runCli([], {
    out: (line) => lines.push(line),
    err: (line) => lines.push(line),
  });
  assert.equal(code, 2);
  assert.ok(lines.some((line) => line.includes('usage:')));
});
