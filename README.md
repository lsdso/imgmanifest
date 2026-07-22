# imgmanifest

Hashes image assets with SHA-256 and writes a JSON manifest for cache busting. The manifest records relative paths, byte sizes, modification times, and digests.

Output is sorted by path so manifest diffs stay stable across runs.

```sh
node --experimental-strip-types src/cli.ts public/img --out manifest.json
```

Use `--ext .png` to limit extensions, `--ignore node_modules` to skip a directory, and `--compact` for one-line JSON.
