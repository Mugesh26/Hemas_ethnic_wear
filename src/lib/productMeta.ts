export type ProductMetadata = {
  hasFeedingZip: boolean
  feedingZipPrice: number // in INR, e.g. 200
  sizes: string[] // e.g. ['S', 'M', 'L', 'XL', 'XXL']
}

export const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'Free Size']

const META_REGEX = /<!--BOUTIQUE_META:([\s\S]*?)-->/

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

  const match = rawDescription.match(META_REGEX)
  let meta: ProductMetadata = {
    hasFeedingZip: false,
    feedingZipPrice: 200,
    sizes: ['Free Size'],
  }

  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1])
      meta = {
        hasFeedingZip: Boolean(parsed.hasFeedingZip),
        feedingZipPrice: Number(parsed.feedingZipPrice) >= 0 ? Number(parsed.feedingZipPrice) : 200,
        sizes: Array.isArray(parsed.sizes) && parsed.sizes.length > 0 ? parsed.sizes : ['Free Size'],
      }
    } catch {
      // Ignore JSON parse error and use defaults
    }
  }

  const cleanDescription = rawDescription.replace(META_REGEX, '').trim()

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

  const trimmedText = (cleanDescription || '').replace(META_REGEX, '').trim()
  return `${trimmedText}\n\n<!--BOUTIQUE_META:${JSON.stringify(metaObj)}-->`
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
