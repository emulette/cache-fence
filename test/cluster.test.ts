import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createFencedCache, type FencedCache } from '../src/index';
import { startClusterFixture, type ClusterFixture } from './cluster-fixture';
import { deferred, poll, storageKeys } from './redis-fixture';

/**
 * Redis Cluster coverage. Boots a real three-master cluster in Docker, so it is gated behind an
 * environment variable and excluded from the default run:
 *
 *     CLUSTER_TESTS=1 npx vitest run test/cluster.test.ts
 *
 * Every key a script touches carries the `{namespace}` hash tag, so the multi-key EVAL stays in
 * one slot, and invalidation has to find its keys on whichever master owns that slot.
 */

const TTL_MS = 60_000;
const SWEEP_KEY_COUNT = 200;

describe.skipIf(process.env.CLUSTER_TESTS !== '1')('redis cluster', () => {
  let fx: ClusterFixture;

  beforeAll(async () => {
    fx = await startClusterFixture();
  });

  afterAll(async () => {
    await fx.stop();
  });

  beforeEach(async () => {
    await fx.flush();
  });

  describe('hash-tag compare-and-set', () => {
    let cache: FencedCache;

    beforeEach(() => {
      cache = createFencedCache({ redis: fx.commands, namespace: 'catalog' });
    });

    it('runs the fenced write through the cluster without a CROSSSLOT error', async () => {
      const before = await cache.generation();
      expect(await cache.setIfGeneration('works', 'v1', before, { ttlMs: TTL_MS })).toBe(true);
      expect(await cache.get<string>('works')).toBe('v1');

      const after = await cache.bumpGeneration();
      expect(after).not.toBe(before);
      expect(await cache.generation()).toBe(after);
      expect(await cache.setIfGeneration('works', 'v2', after, { ttlMs: TTL_MS })).toBe(true);
      expect(await cache.get<string>('works')).toBe('v2');
    });

    it('serves fresh and stale hits with one snapshot read through the cluster', async () => {
      let reads = 0;
      const cache = createFencedCache({
        namespace: 'catalog',
        redis: {
          ...fx.commands,
          eval: (script, options) => {
            if (options.arguments.length === 1) {
              reads += 1;
            }
            return fx.commands.eval(script, options);
          },
        },
      });
      const options = { ttlMs: TTL_MS, staleTtlMs: TTL_MS * 2 };
      const generation = await cache.generation();
      await cache.getOrCompute('works', async () => 'v1', options);
      reads = 0;
      expect(await cache.getOrCompute('works', async () => 'unexpected', options)).toBe('v1');
      expect(reads).toBe(1);

      await fx.cluster.unlink(storageKeys.fresh('catalog', 'works'));
      reads = 0;
      const gate = deferred();
      try {
        expect(
          await cache.getOrCompute(
            'works',
            async () => {
              await gate.promise;
              return 'v2';
            },
            options,
          ),
        ).toBe('v1');
        expect(reads).toBe(1);
      } finally {
        gate.resolve();
        await poll(
          async () =>
            (await fx.cluster.get(storageKeys.stale('catalog', 'works'))) === `${generation}\n"v2"`,
        );
      }
      expect(await cache.get('works')).toBe('v2');
    });
  });

  describe('invalidation sweep', () => {
    // Chosen so their counters land on three different masters, which is asserted below.
    const namespaces = ['orders', 'catalog', 'users'];

    it('sweeps a namespace that lives on a master the scan does not start from', async () => {
      const addresses = await Promise.all(
        namespaces.map((namespace) => fx.masterAddressForKey(storageKeys.counter(namespace))),
      );
      expect(new Set(addresses).size).toBe(namespaces.length);

      // The sweep starts at the first master in the topology, so the namespace being swept
      // must live elsewhere: only then does finding its keys prove the walk continued.
      const sweptIndex = addresses.findIndex((address) => address !== fx.masterAddresses[0]);
      expect(sweptIndex).toBeGreaterThanOrEqual(0);
      const swept = namespaces[sweptIndex];
      const untouched = namespaces.filter((_unused, index) => index !== sweptIndex);

      const cache = createFencedCache({ redis: fx.commands, namespace: swept });
      const generation = await cache.generation();
      await Promise.all(
        Array.from({ length: SWEEP_KEY_COUNT }, (_unused, index) =>
          cache.setIfGeneration(`item:${index}`, index, generation, { ttlMs: TTL_MS }),
        ),
      );
      const neighbours = untouched.map((namespace) =>
        createFencedCache({ redis: fx.commands, namespace }),
      );
      await Promise.all(
        neighbours.map(async (neighbour) =>
          neighbour.setIfGeneration('kept', 'v1', await neighbour.generation(), { ttlMs: TTL_MS }),
        ),
      );

      const neighbourGenerations = await Promise.all(
        neighbours.map((neighbour) => neighbour.generation()),
      );
      const result = await cache.invalidate();

      expect(result.deletedKeys).toBe(SWEEP_KEY_COUNT);
      expect(await cache.get('item:0')).toBeUndefined();
      expect(await cache.get(`item:${SWEEP_KEY_COUNT - 1}`)).toBeUndefined();
      // The counter sits outside the swept prefix, so the fence survives its own invalidation.
      expect(result.generation).not.toBe(generation);
      expect(await cache.generation()).toBe(result.generation);
      // Other namespaces are scanned too, but MATCH keeps the sweep to its own keys.
      for (const neighbour of neighbours) {
        expect(await neighbour.get<string>('kept')).toBe('v1');
        expect(neighbourGenerations).toContain(await neighbour.generation());
      }
    });
  });
});
