import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { buildManifest, writeManifest } from './manifest.ts';

export interface CliIO {
  out: (text: string) => void;
  err: (text: string) => void;
}

const USAGE = 'usage: imgmanifest <dir> [--out manifest.json] [--ext .png] [--ignore node_modules] [--compact]';

function defaultIO(): CliIO {
  return { out: (text) => console.log(text), err: (text) => console.error(text) };
}

export async function runCli(argv: string[], io: CliIO = defaultIO()): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string', short: 'o' },
        ext: { type: 'string', multiple: true },
        ignore: { type: 'string', multiple: true },
        compact: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    io.err(USAGE);
    return 2;
  }

  if (parsed.values.help) {
    io.out(USAGE);
    return 0;
  }

  if (parsed.positionals.length !== 1) {
    io.err(USAGE);
    return 2;
  }

  const root = parsed.positionals[0];
  const outPath = parsed.values.out ?? 'manifest.json';
  try {
    const manifest = await buildManifest(root, {
      extensions: parsed.values.ext,
      ignore: parsed.values.ignore,
    });
    await writeManifest(manifest, outPath, Boolean(parsed.values.compact));
    io.out(`wrote ${outPath} (${manifest.count} entries, ${manifest.totalBytes} bytes)`);
    return 0;
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  const code = await runCli(argv);
  process.exitCode = code;
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
