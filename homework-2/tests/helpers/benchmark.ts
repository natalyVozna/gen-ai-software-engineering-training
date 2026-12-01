export async function benchmark(
  name: string,
  limitMs: number,
  run: () => Promise<void> | void,
) {
  const start = performance.now();
  await run();
  const elapsed = performance.now() - start;
  process.stdout.write(
    `[benchmark] ${name}: ${elapsed.toFixed(0)} ms (limit ${limitMs} ms)\n`,
  );
  expect(elapsed).toBeLessThan(limitMs);
}
