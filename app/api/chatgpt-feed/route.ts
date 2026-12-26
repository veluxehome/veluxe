import { NextResponse } from 'next/server';
import { gzipSync } from 'zlib';
import { products } from '@/data';
import { productPrices } from '@/data/prices';

const CATEGORY_MAP: Record<string, string> = {
  'koltuk-takimlari': 'Mobilya > Oturma Odası > Koltuk Takımları',
  'modern-koltuk-takimlari': 'Mobilya > Oturma Odası > Modern Koltuklar',
  'chester-koltuk-takimlari': 'Mobilya > Oturma Odası > Chester Koltuklar',
  'kose-koltuk-takimlari': 'Mobilya > Oturma Odası > Köşe Koltukları',
  'berjer-modelleri': 'Mobilya > Oturma Odası > Berjerler',
  'puf-modelleri': 'Mobilya > Oturma Odası > Puf ve Bench',
};

export async function GET() {
  const baseUrl = 'https://www.veluxe.com.tr';
  const brand = 'Veluxe Home';
  const currency = 'TRY';
  const targetCountries = ['TR'];

  const lines: string[] = [];

  for (const product of products) {
    const priceObj = productPrices[product.sku];
    if (!priceObj || !priceObj.hakikiDeri || priceObj.hakikiDeri === '0 TL') {
      continue;
    }

    const rawPrice = parseInt(priceObj.hakikiDeri.replace(/[^0-9]/g, ''), 10);
    if (!rawPrice || rawPrice <= 0) continue;

    const mainImage = product.images?.[0];
    if (!mainImage) continue;

    // HTML temizliği ve şemadaki karakter limitleri (title <= 150, description <= 5000)
    const title = `${brand} ${product.title}`.trim().slice(0, 150);
    const cleanDesc = (product.shortDescription || product.title)
      .replace(/<[^>]*>?/gm, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 5000);

    // Ürün URL'si: Sitedeki detay sayfan farklı bir rotadaysa (/urunler/ veya /koleksiyonlar/ gibi) bu satırı güncelle
    const productSlug = (product as { slug?: string }).slug || product.sku.toLowerCase();
    const productUrl = `${baseUrl}/urun/${productSlug}`;

    const fullImages = product.images
      .filter((img: string) => Boolean(img))
      .map((img: string) => (img.startsWith('http') ? img : `${baseUrl}${img}`));

    // Şemadaki 10 zorunlu alan + temel opsiyonel alanlar
    const record: Record<string, unknown> = {
      item_id: String(product.sku),
      title,
      description: cleanDesc,
      url: productUrl,
      brand,
      seller_name: brand,
      seller_url: baseUrl,
      image_url: fullImages[0],
      availability: 'in_stock',
      price: `${rawPrice.toFixed(2)} ${currency}`,
      target_countries: targetCountries,
      is_eligible_search: true,
      condition: 'new',
      material: 'Hakiki Deri, Ahşap',
    };

    if (CATEGORY_MAP[product.categorySlug]) {
      record.product_category = CATEGORY_MAP[product.categorySlug];
    }

    if (fullImages.length > 1) {
      record.additional_image_urls = fullImages.slice(1);
    }

    // Boyutlar: Şema en az 2 pozitif ölçüm ve unit istiyor; yoksa alanı hiç eklemiyoruz
    if (product.features?.dimensions) {
      const nums = product.features.dimensions.match(/\d+/g);
      if (nums && nums.length >= 2) {
        const dims: Record<string, string> = {
          width: nums[0],
          length: nums[1],
          unit: 'cm',
        };
        if (nums[2]) {
          dims.height = nums[2];
        }
        record.dimensions = dims;
      }
    }

    lines.push(JSON.stringify(record));
  }

  const jsonlBody = lines.join('\n') + '\n';
  const gzipped = gzipSync(Buffer.from(jsonlBody, 'utf-8'));

  return new NextResponse(gzipped, {
    headers: {
      'Content-Type': 'application/gzip',
      'Content-Disposition': 'attachment; filename="veluxe-products.jsonl.gz"',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
