import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectImages } from '../src/manifest.ts';

test('ignore filters a directory name', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'imgmanifest-ignore-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'cache'), { recursive: true });
  await writeFile(join(dir, 'logo.png'), 'png');
  await writeFile(join(dir, 'cache', 'hero.png'), 'png');
  const files = await collectImages(dir, { ignore: ['cache'] });
  assert.deepEqual(files, ['logo.png']);
});
