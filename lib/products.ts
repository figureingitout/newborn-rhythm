export type Offer = { merchant: string; link: string; price?: number };
export type Product = { code: string; name: string; brand?: string; image?: string; offers: Offer[] };

const getJson = async (url: string) => {
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
};

export async function lookupProduct(raw: string): Promise<Product | null> {
  const code = raw.trim();
  const tries = [code];
  if (code.length === 13 && code.startsWith('0')) tries.push(code.slice(1));
  for (const c of tries) {
    const u = await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${c}`);
    const it = u?.items?.[0];
    if (it?.title) {
      return { code, name: String(it.title), brand: it.brand || undefined, image: it.images?.[0], offers: (it.offers ?? []).filter((o: any) => o?.link).slice(0, 4).map((o: any) => ({ merchant: o.merchant || o.domain || 'Store', link: o.link, price: typeof o.price === 'number' ? o.price : undefined })) };
    }
  }
  for (const c of tries) {
    const o = await getJson(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=product_name,brands,image_front_small_url`);
    const p = o?.product;
    if (o?.status === 1 && p?.product_name) {
      return { code, name: String(p.product_name), brand: String(p.brands || '').split(',')[0].trim() || undefined, image: p.image_front_small_url, offers: [] };
    }
  }
  return null;
}

export function buyLinks(name: string, brand?: string): { label: string; url: string }[] {
  const q = encodeURIComponent(brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name);
  return [
    { label: 'Amazon', url: `https://www.amazon.com/s?k=${q}` },
    { label: 'Target', url: `https://www.target.com/s?searchTerm=${q}` },
    { label: 'Walmart', url: `https://www.walmart.com/search?q=${q}` },
    { label: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${q}` },
  ];
}
