import { CatalogCacheService } from './catalog-cache.service';

describe('CatalogCacheService', () => {
  let cache: CatalogCacheService;

  beforeEach(() => {
    cache = new CatalogCacheService(undefined);
  });

  afterEach(() => {
    cache.onModuleDestroy();
  });

  it('stores, retrieves, and invalidates keys by prefix in memory fallback mode', async () => {
    await cache.set('catalog:categories', [{ id: '1', name: 'Laptop' }], 60);
    await cache.set('catalog:facets', { colors: [] }, 60);
    await cache.set('other:key', { ok: true }, 60);

    expect(await cache.get('catalog:categories')).toEqual([{ id: '1', name: 'Laptop' }]);

    await cache.invalidatePrefix('catalog:');

    expect(await cache.get('catalog:categories')).toBeNull();
    expect(await cache.get('catalog:facets')).toBeNull();
    expect(await cache.get('other:key')).toEqual({ ok: true });
  });

  it('computes value only once inside TTL when using getOrSet', async () => {
    const loader = jest.fn().mockResolvedValue({ count: 14 });

    const first = await cache.getOrSet('catalog:test', 60, loader);
    const second = await cache.getOrSet('catalog:test', 60, loader);

    expect(first).toEqual({ count: 14 });
    expect(second).toEqual({ count: 14 });
    expect(loader).toHaveBeenCalledTimes(1);
  });
});
