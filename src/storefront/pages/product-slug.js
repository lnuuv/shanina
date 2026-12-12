import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { ChevronRight } from 'lucide-react';
import { href, isLocale, pick } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { mediaUrl, SITE_URL } from '@/lib/env';
import { brandName, JsonLd } from '@/lib/seo';
import { VariantImageProvider } from '@/components/product/variant-image';
import { ProductGallery } from '@/components/product/product-gallery';
import { ProductBuy } from '@/components/product/product-buy';
import { ProductRail, SectionHeading } from '@/components/home/sections';
export default function ProductPage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const product = loadedProduct;
    if (!product)
        notFound();
    const dict = getDictionary(locale);
    const settings = config?.settings;
    const name = pick(product, 'name', locale);
    const description = pick(product, 'description', locale);
    const attr = product.attributes;
    const storage = locale === 'ar' ? attr.storage_ar : attr.storage_en;
    const size = pick(product, 'size', locale);
    const images = [...new Set([product.image_path, ...(product.gallery ?? []), ...product.variants.map((v) => v.image_path)]
            .filter((x) => !!x))];
    const currency = settings?.currency?.code || 'JOD';
    const url = `${SITE_URL}/${locale}/product/${product.slug}`;
    const availability = (inStock) => `https://schema.org/${product.is_available && inStock ? 'InStock' : 'OutOfStock'}`;
    const jsonLd = {
        '@context': 'https://schema.org', '@type': 'Product', name, description: description || undefined, sku: product.sku || undefined,
        image: images.length ? images.map((i) => mediaUrl(i)) : [`${SITE_URL}/brand/og.png`], url,
        category: pick(product.category, 'name', locale), brand: { '@type': 'Brand', name: brandName(settings, locale) },
        offers: product.variants.length
            ? { '@type': 'AggregateOffer', priceCurrency: currency, lowPrice: Math.min(...product.variants.map((v) => v.price)).toFixed(3),
                highPrice: Math.max(...product.variants.map((v) => v.price)).toFixed(3), offerCount: product.variants.length,
                availability: availability(product.variants.some((v) => v.in_stock)) }
            : { '@type': 'Offer', priceCurrency: currency, price: product.price.toFixed(3), availability: availability(product.stock.in_stock), url },
    };
    const crumbs = {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
            { '@type': 'ListItem', position: 1, name: dict.nav.shop, item: `${SITE_URL}/${locale}/shop` },
            { '@type': 'ListItem', position: 2, name: pick(product.category, 'name', locale), item: `${SITE_URL}/${locale}/shop?category=${product.category.slug}` },
            { '@type': 'ListItem', position: 3, name, item: url },
        ],
    };
    return (_jsxs(_Fragment, { children: [_jsx(JsonLd, { data: jsonLd }), _jsx(JsonLd, { data: crumbs }), _jsxs("div", { className: "container-x pb-10 pt-6 md:pt-10", children: [_jsx("nav", { "aria-label": "Breadcrumb", className: "mb-6 text-sm text-muted", children: _jsxs("ol", { className: "flex flex-wrap items-center gap-1.5", children: [_jsx("li", { children: _jsx(Link, { className: "hover:text-ink", href: href(locale, '/shop'), children: dict.nav.shop }) }), _jsx("li", { "aria-hidden": true, children: _jsx(ChevronRight, { size: 14, className: "rtl:rotate-180" }) }), _jsx("li", { children: _jsx(Link, { className: "hover:text-ink", href: href(locale, `/shop?category=${product.category.slug}`), children: pick(product.category, 'name', locale) }) }), _jsx("li", { "aria-hidden": true, children: _jsx(ChevronRight, { size: 14, className: "rtl:rotate-180" }) }), _jsx("li", { "aria-current": "page", className: "text-ink", children: name })] }) }), _jsx(VariantImageProvider, { initial: (product.variants.find((v) => v.is_default && v.in_stock) ?? product.variants.find((v) => v.in_stock) ?? product.variants[0])?.image_path ?? null, children: _jsxs("div", { className: "grid gap-8 md:grid-cols-2 md:gap-10 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-16", children: [_jsx(ProductGallery, { images: images, visual: product.visual, alt: name, label: dict.product.gallery }), _jsxs("div", { className: "lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start lg:pt-6", children: [_jsxs("p", { className: "eyebrow mb-4", children: [pick(product.category, 'name', locale), size ? ` · ${size}` : ''] }), _jsx("h1", { className: "font-display text-[length:var(--text-display-md)] leading-[1.05]", children: name }), description && _jsx("p", { className: "mt-5 max-w-[52ch] text-lg leading-relaxed text-ink-soft", children: description }), _jsx("div", { className: "mt-8 border-t border-line pt-8", children: _jsx(ProductBuy, { product: product }) }), (storage || product.sku) && (_jsxs("dl", { className: "mt-10 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3 border-t border-line pt-6 text-sm", children: [storage && _jsxs(_Fragment, { children: [_jsx("dt", { className: "text-muted", children: dict.product.storage }), _jsx("dd", { children: storage })] }), _jsx("dt", { className: "text-muted", children: dict.product.category }), _jsx("dd", { children: pick(product.category, 'name', locale) }), product.sku && _jsxs(_Fragment, { children: [_jsx("dt", { className: "text-muted", children: dict.product.sku }), _jsx("dd", { children: _jsx("span", { className: "num ltr inline-block", children: product.sku }) })] })] }))] })] }) })] }), product.related.length > 0 && (_jsxs("section", { className: "container-x py-20", children: [_jsx(SectionHeading, { locale: locale, title: dict.product.related, link: { href: `/shop?category=${product.category.slug}`, label: dict.actions.seeAll } }), _jsx(ProductRail, { products: product.related, locale: locale, dict: dict })] }))] }));
}
