/**
 * Session 1 Activity: Prototype Monitoring
 * Requirement update: 4 test cases (instead of 3)
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const measureMs = async (fn) => {
  const start = performance.now();
  const result = await fn();
  const end = performance.now();
  return { durationMs: Number((end - start).toFixed(2)), result };
};

const runSamples = async (inputs, runner) => {
  const rows = [];
  for (const input of inputs) {
    const run = await measureMs(() => runner(input));
    rows.push({ input, ...run });
  }
  return rows;
};

describe('Session 1 Activity — Prototype Monitoring (4 test cases)', () => {
  // ══════════════════════════════════════════════════════
  // TEST CASE 1 — Function Run
  // ══════════════════════════════════════════════════════
  it('Test Case 1 — function run timing (4 inputs)', async () => {
    const criticalFunction = (size) => {
      const arr = Array.from({ length: size }, (_, i) => size - i);
      return arr.sort((a, b) => a - b)[0];
    };

    const samples = await runSamples([500, 1000, 3000, 6000], criticalFunction);

    expect(samples).toHaveLength(4);
    samples.forEach((s) => {
      expect(s.durationMs).toBeGreaterThanOrEqual(0);
      expect(s.result).toBe(1);
    });

    console.log('[Session 1][TC1] Function run results:', samples);
    console.log('[Session 1][TC1] Identified bottleneck: sort loop iteration as input size increases.');
  });

  // ══════════════════════════════════════════════════════
  // TEST CASE 2 — API Call
  // ══════════════════════════════════════════════════════
  it('Test Case 2 — API call timing (4 calls)', async () => {
    const fakeApiCall = async (networkDelayMs) => {
      await sleep(networkDelayMs);
      return { ok: true, status: 200 };
    };

    const samples = await runSamples([60, 90, 120, 150], fakeApiCall);

    expect(samples).toHaveLength(4);
    samples.forEach((s, idx) => {
      expect(s.result).toEqual({ ok: true, status: 200 });
      expect(s.durationMs).toBeGreaterThanOrEqual([60, 90, 120, 150][idx] - 10);
    });

    console.log('[Session 1][TC2] API call results:', samples);
    console.log('[Session 1][TC2] Identified bottleneck: network request delay dominates response time.');
  });

  // ══════════════════════════════════════════════════════
  // TEST CASE 3 — Contract Function Gas
  // ══════════════════════════════════════════════════════
  it('Test Case 3 — contract gas tracking (4 operations)', () => {
    const estimateGas = (operation) => {
      const table = {
        readOnly: 21000,
        singleWrite: 50000,
        multiWrite: 90000,
        writeWithEvent: 120000
      };
      return table[operation];
    };

    const operations = ['readOnly', 'singleWrite', 'multiWrite', 'writeWithEvent'];
    const samples = operations.map((op) => ({ operation: op, gasUsed: estimateGas(op) }));

    expect(samples).toEqual([
      { operation: 'readOnly', gasUsed: 21000 },
      { operation: 'singleWrite', gasUsed: 50000 },
      { operation: 'multiWrite', gasUsed: 90000 },
      { operation: 'writeWithEvent', gasUsed: 120000 }
    ]);

    console.log('[Session 1][TC3] Contract gas results:', samples);
    console.log('[Session 1][TC3] Identified bottleneck: storage writes and emitted events are expensive.');
  });

  // ══════════════════════════════════════════════════════
  // TEST CASE 4 — Forecast Processing
  // ══════════════════════════════════════════════════════
  it('Test Case 4 — forecast processing timing (4 batch sizes)', async () => {
    const processForecastBatch = async (batchSize) => {
      // Simulate heavier CPU + IO for larger batch sizes
      const simulatedDelay = Math.round(batchSize * 0.02);
      await sleep(simulatedDelay);
      return { batchSize, processed: batchSize };
    };

    const sizes = [100, 500, 1000, 2000];
    const samples = await runSamples(sizes, processForecastBatch);

    expect(samples).toHaveLength(4);
    samples.forEach((s, idx) => {
      expect(s.result.processed).toBe(sizes[idx]);
      expect(s.durationMs).toBeGreaterThanOrEqual(0);
    });

    console.log('[Session 1][TC4] Forecast processing results:', samples);
    console.log('[Session 1][TC4] Identified bottleneck: batch processing time grows with data volume.');
  });
});

