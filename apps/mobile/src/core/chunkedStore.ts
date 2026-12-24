export type KV = { getItemAsync(k: string): Promise<string | null>; setItemAsync(k: string, v: string): Promise<void>; deleteItemAsync(k: string): Promise<void> };
const SIZE = 1000; // le coffre du téléphone limite chaque valeur à environ 2 Ko

/** Garde la session dans le coffre sécurisé du téléphone, découpée en morceaux. */
export function chunkedStore(kv: KV) {
  const count = async (k: string) => Number((await kv.getItemAsync(k)) ?? 0);
  return {
    async getItem(k: string) {
      const n = await count(k);
      if (!n) return null;
      const parts = await Promise.all(Array.from({ length: n }, (_, i) => kv.getItemAsync(`${k}.${i}`)));
      return parts.some((p) => p === null) ? null : parts.join('');
    },
    async setItem(k: string, v: string) {
      const old = await count(k), n = Math.max(1, Math.ceil(v.length / SIZE));
      for (let i = 0; i < n; i++) await kv.setItemAsync(`${k}.${i}`, v.slice(i * SIZE, (i + 1) * SIZE));
      await kv.setItemAsync(k, String(n));
      for (let i = n; i < old; i++) await kv.deleteItemAsync(`${k}.${i}`);
    },
    async removeItem(k: string) {
      const n = await count(k);
      await kv.deleteItemAsync(k);
      for (let i = 0; i < n; i++) await kv.deleteItemAsync(`${k}.${i}`);
    },
  };
}
