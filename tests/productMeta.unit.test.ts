import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseProductDescription,
  serializeProductDescription,
  extractBaseSku,
  generateNextHewSku,
  buildSizeVariants,
  getVariantForSize,
  getSizeStockMap,
  getProductTotalStock,
} from '../src/lib/productMeta'

test('productMeta parsing, SKU generation, and per-size stock logic', async (t) => {
  await t.test('serializeProductDescription and parseProductDescription round-trip cleanly', () => {
    const serialized = serializeProductDescription('Elegant cotton kurti with embroidery.', {
      hasFeedingZip: true,
      feedingZipPrice: 250,
      sizes: ['S', 'M', 'L'],
    })

    const { cleanDescription, meta } = parseProductDescription(serialized)
    assert.equal(cleanDescription, 'Elegant cotton kurti with embroidery.')
    assert.equal(meta.hasFeedingZip, true)
    assert.equal(meta.feedingZipPrice, 250)
    assert.deepEqual(meta.sizes, ['S', 'M', 'L'])
  })

  await t.test('parseProductDescription strips malformed/repeated metadata safely in linear time', () => {
    const weirdInput = `Prefix <!--BOUTIQUE_META:{"hasFeedingZip":false,"sizes":["M"]}--> Middle <!--BOUTIQUE_META:{"sizes":["L"]}--> Suffix`
    const { cleanDescription, meta } = parseProductDescription(weirdInput)
    assert.equal(cleanDescription, 'Prefix  Middle  Suffix')
    assert.deepEqual(meta.sizes, ['M'])
  })

  await t.test('extractBaseSku strips size and ZIP suffixes cleanly', () => {
    assert.equal(extractBaseSku('HEW-1004-XL-ZIP'), 'HEW-1004')
    assert.equal(extractBaseSku('HEW-1004-FreeSize'), 'HEW-1004')
    assert.equal(extractBaseSku('HEW-1001'), 'HEW-1001')
  })

  await t.test('generateNextHewSku finds highest HEW sequence and increments', () => {
    assert.equal(generateNextHewSku([]), 'HEW-1001')
    assert.equal(generateNextHewSku(['HEW-1001-S', 'HEW-1004-XL-ZIP']), 'HEW-1005')
  })

  await t.test('buildSizeVariants assigns per-size stock without dividing across sizes', () => {
    const variants = buildSizeVariants({
      baseSku: 'HEW-1010',
      sizes: ['S', 'M', 'L'],
      hasFeedingZip: true,
      pricePaise: 150000,
      salePricePaise: 120000,
      zipPricePaise: 20000,
      defaultStockPerSize: 10,
      sizeStocks: { S: 0, M: 10, L: 5 },
    })

    assert.equal(variants.length, 6)
    assert.equal(getVariantForSize(variants, 'S', false)?.stockQuantity, 0)
    assert.equal(getVariantForSize(variants, 'S', true)?.stockQuantity, 0)
    assert.equal(getVariantForSize(variants, 'M', false)?.stockQuantity, 10)
    assert.equal(getVariantForSize(variants, 'L', true)?.stockQuantity, 5)
    assert.deepEqual(getSizeStockMap(variants, ['S', 'M', 'L']), { S: 0, M: 10, L: 5 })
    assert.equal(getProductTotalStock(variants), 15)
  })
})
