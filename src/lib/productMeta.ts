export type ProductMetadata = {
  hasFeedingZip: boolean
  feedingZipPrice: number // in INR, e.g. 200
  sizes: string[] // e.g. ['S', 'M', 'L', 'XL', 'XXL']
}

export const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'Free Size']

const META_START = '<!--BOUTIQUE_META:'
const META_END = '-->'

/**
 * Extracts and strips boutique metadata comment block(s) in linear time without
 * regex backtracking.
 */
function splitBoutiqueMeta(raw: string): {
  cleanDescription: string
  jsonPayload: string | null
} {
  let current = raw
  let firstPayload: string | null = null

  while (true) {
    const startIdx = current.indexOf(META_START)
    if (startIdx === -1) break

    const payloadStart = startIdx + META_START.length
    const endIdx = current.indexOf(META_END, payloadStart)
    if (endIdx === -1) break

    if (firstPayload === null) {
      firstPayload = current.slice(payloadStart, endIdx)
    }
    current = `${current.slice(0, startIdx)}${current.slice(endIdx + META_END.length)}`
  }

  return {
    cleanDescription: current.trim(),
    jsonPayload: firstPayload,
  }
}

export function parseProductDescription(rawDescription?: string | null): {
  cleanDescription: string
  meta: ProductMetadata
} {
  if (!rawDescription) {
    return {
      cleanDescription: '',
      meta: {
        hasFeedingZip: false,
        feedingZipPrice: 200,
        sizes: ['Free Size'],
      },
    }
  }

  const { cleanDescription, jsonPayload } = splitBoutiqueMeta(rawDescription)
  let meta: ProductMetadata = {
    hasFeedingZip: false,
    feedingZipPrice: 200,
    sizes: ['Free Size'],
  }

  if (jsonPayload) {
    try {
      const parsed = JSON.parse(jsonPayload)
      meta = {
        hasFeedingZip: Boolean(parsed.hasFeedingZip),
        feedingZipPrice: Number(parsed.feedingZipPrice) >= 0 ? Number(parsed.feedingZipPrice) : 200,
        sizes: Array.isArray(parsed.sizes) && parsed.sizes.length > 0 ? parsed.sizes : ['Free Size'],
      }
    } catch {
      // Ignore JSON parse error and use defaults
    }
  }

  return { cleanDescription, meta }
}

export function serializeProductDescription(
  cleanDescription: string,
  meta: {
    hasFeedingZip?: boolean
    feedingZipPrice?: number
    sizes?: string[]
  }
): string {
  const metaObj = {
    hasFeedingZip: Boolean(meta.hasFeedingZip),
    feedingZipPrice: Number(meta.feedingZipPrice) || 200,
    sizes: meta.sizes && meta.sizes.length > 0 ? meta.sizes : ['Free Size'],
  }

  const trimmedText = splitBoutiqueMeta(cleanDescription || '').cleanDescription
  return `${trimmedText}\n\n${META_START}${JSON.stringify(metaObj)}${META_END}`
}

/**
 * Cleanly extracts the base product SKU by stripping trailing variant attributes
 * (-ZIP and -Size) without breaking base SKUs that contain multiple hyphens (e.g. HB-BAN-002).
 */
export function extractBaseSku(sku: string | null | undefined): string {
  if (!sku) return ''
  let cleaned = sku.trim()
  // 1. Remove trailing -ZIP if present
  cleaned = cleaned.replace(/-ZIP$/i, '')

  // 2. Remove known trailing size suffixes
  const knownSizes = [
    'FreeSize', 'Free Size', 'freesize',
    '3XL', 'XXL', '2XL', 'XL', 'XS', 'S', 'M', 'L'
  ]
  for (const s of knownSizes) {
    const cleanPattern = s.replace(/[^a-zA-Z0-9]/g, '')
    const regex = new RegExp(`-${cleanPattern}$`, 'i')
    if (regex.test(cleaned)) {
      cleaned = cleaned.replace(regex, '')
      break
    }
  }

  return cleaned
}

/**
 * Calculates the next sequential product SKU with the prefix "HEW-" followed by a 4-digit number.
 * e.g., HEW-1001, HEW-1002, HEW-1003...
 * Accepts an array of existing SKU strings or product objects with variants.
 */
export function generateNextHewSku(
  existingSkusOrProducts?: Array<string | { variants?: Array<{ sku?: string }> } | null | undefined>
): string {
  let maxNumber = 1000 // default starting floor so first SKU is HEW-1001

  if (!existingSkusOrProducts || !Array.isArray(existingSkusOrProducts)) {
    return 'HEW-1001'
  }

  const skus: string[] = []
  for (const item of existingSkusOrProducts) {
    if (!item) continue
    if (typeof item === 'string') {
      skus.push(item)
    } else if (typeof item === 'object' && item.variants && Array.isArray(item.variants)) {
      for (const v of item.variants) {
        if (v && v.sku) skus.push(v.sku)
      }
    }
  }

  // Regex matches HEW-1001, HEW1001, hew-1001, etc.
  const regex = /HEW-?(\d{4,})/i

  for (const s of skus) {
    const match = s.match(regex)
    if (match && match[1]) {
      const num = parseInt(match[1], 10)
      if (!isNaN(num) && num > maxNumber) {
        maxNumber = num
      }
    }
  }

  const nextNumber = maxNumber + 1
  return `HEW-${nextNumber}`
}

export type StockVariantLike = {
  size?: string | null
  color?: string | null
  stockQuantity: number
}

/**
 * Resolves the stock quantity for a specific size using a per-size stock map,
 * falling back to the provided default per-size stock (non-negative integer).
 */
export function resolveSizeStock(
  size: string,
  sizeStocks: Record<string, number | string> | undefined | null,
  defaultPerSizeStock: number
): number {
  const safeDefault = Number.isFinite(defaultPerSizeStock) && defaultPerSizeStock >= 0
    ? Math.floor(defaultPerSizeStock)
    : 0

  if (sizeStocks && typeof sizeStocks === 'object' && size in sizeStocks) {
    const raw = Number(sizeStocks[size])
    if (Number.isFinite(raw) && raw >= 0) {
      return Math.floor(raw)
    }
  }
  return safeDefault
}

/**
 * Finds the matching variant for a given size and Feeding Zip option.
 */
export function getVariantForSize<T extends StockVariantLike>(
  variants: T[],
  size: string,
  withFeedingZip: boolean
): T | undefined {
  if (!variants || variants.length === 0) return undefined
  const targetColor = withFeedingZip ? 'Feeding Zip' : 'Standard'

  return (
    variants.find(
      (v) => (v.size === size || (!v.size && size === 'Free Size')) && v.color === targetColor
    ) ||
    variants.find(
      (v) => v.size === size || (!v.size && size === 'Free Size')
    )
  )
}

/**
 * Extracts a per-size stock map from existing product variants without double-counting Feeding Zip rows.
 */
export function getSizeStockMap(
  variants: StockVariantLike[],
  sizes: string[]
): Record<string, number> {
  const map: Record<string, number> = {}
  for (const sz of sizes) {
    const matched = getVariantForSize(variants, sz, false)
    map[sz] = matched ? Math.max(0, matched.stockQuantity ?? 0) : 0
  }
  return map
}

/**
 * Computes total physical units across all unique sizes without double-counting Feeding Zip add-on variants.
 */
export function getProductTotalStock(variants: StockVariantLike[]): number {
  if (!variants || variants.length === 0) return 0
  const stockBySize = new Map<string, number>()

  for (const v of variants) {
    const key = v.size || 'Free Size'
    const qty = Math.max(0, v.stockQuantity ?? 0)
    // Prefer Standard variant stock over Feeding Zip duplicate row when both exist
    if (!stockBySize.has(key) || v.color !== 'Feeding Zip') {
      stockBySize.set(key, qty)
    }
  }

  let total = 0
  for (const qty of stockBySize.values()) {
    total += qty
  }
  return total
}

/**
 * Builds standard and optional Feeding Zip variant records for each selected size,
 * assigning per-size stock quantities without dividing across sizes.
 */
export function buildSizeVariants(params: {
  baseSku: string
  sizes: string[]
  hasFeedingZip: boolean
  pricePaise: number
  salePricePaise: number | null
  zipPricePaise: number
  defaultStockPerSize: number
  sizeStocks?: Record<string, number | string> | null
}) {
  const {
    baseSku,
    sizes,
    hasFeedingZip,
    pricePaise,
    salePricePaise,
    zipPricePaise,
    defaultStockPerSize,
    sizeStocks,
  } = params

  const variants: Array<{
    sku: string
    size: string
    color: string
    price: number
    salePrice: number | null
    stockQuantity: number
  }> = []

  for (const sz of sizes) {
    const cleanSz = sz.replace(/[^a-zA-Z0-9]/g, '')
    const targetSku =
      sizes.length === 1 && cleanSz === 'FreeSize' && !hasFeedingZip
        ? baseSku
        : `${baseSku}-${cleanSz}`

    const qtyForSize = resolveSizeStock(sz, sizeStocks, defaultStockPerSize)

    variants.push({
      sku: targetSku,
      size: sz,
      color: 'Standard',
      price: pricePaise,
      salePrice: salePricePaise,
      stockQuantity: qtyForSize,
    })

    if (hasFeedingZip) {
      variants.push({
        sku: `${baseSku}-${cleanSz}-ZIP`,
        size: sz,
        color: 'Feeding Zip',
        price: pricePaise + zipPricePaise,
        salePrice: salePricePaise !== null ? salePricePaise + zipPricePaise : null,
        stockQuantity: qtyForSize,
      })
    }
  }

  return variants
}
