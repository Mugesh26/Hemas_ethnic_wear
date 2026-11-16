import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/backend/db/prisma'
import { requireAdmin } from '@/backend/auth/session'
import { validateCsrf, csrfErrorResponse } from '@/lib/csrf'
import { serializeProductDescription, generateNextHewSku } from '@/lib/productMeta'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const categorySlug = searchParams.get('category')
    const search = searchParams.get('search')

    const whereClause: any = {
      isArchived: false,
    }

    if (categorySlug && categorySlug !== 'all') {
      whereClause.category = { slug: categorySlug }
    }

    if (search) {
      whereClause.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ]
    }

    const products = await prisma.product.findMany({
      where: whereClause,
      include: {
        category: true,
        variants: true,
        media: {
          include: {
            mediaAsset: true,
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ products })
  } catch (error: any) {
    console.error('Fetch products error:', error)
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!validateCsrf(req)) {
      return csrfErrorResponse()
    }

    await requireAdmin()

    const {
      name,
      description,
      categoryId,
      price,
      salePrice,
      actualPrice,
      sellingPrice,
      stockQuantity,
      images,
      imageUrl,
      sku,
      sizes,
      hasFeedingZip,
      feedingZipPrice,
    } = await req.json()

    // Determine actual MRP price and selling/offer price
    const inputActual = actualPrice !== undefined && actualPrice !== null && actualPrice !== ''
      ? Number(actualPrice)
      : (price !== undefined && price !== null && price !== '' ? Number(price) : null)

    const inputSelling = sellingPrice !== undefined && sellingPrice !== null && sellingPrice !== ''
      ? Number(sellingPrice)
      : (salePrice !== undefined && salePrice !== null && salePrice !== '' ? Number(salePrice) : null)

    if (!name || (!inputActual && !inputSelling)) {
      return NextResponse.json(
        { error: 'Product name and price (Selling Price or Actual Price) are required' },
        { status: 400 }
      )
    }

    let variantPricePaise = 0
    let variantSalePricePaise: number | null = null

    if (inputActual !== null && inputSelling !== null && inputActual > 0 && inputSelling > 0) {
      if (inputActual > inputSelling) {
        variantPricePaise = Math.round(inputActual * 100)
        variantSalePricePaise = Math.round(inputSelling * 100)
      } else {
        variantPricePaise = Math.round(inputSelling * 100)
        variantSalePricePaise = null
      }
    } else if (inputSelling !== null && inputSelling > 0) {
      variantPricePaise = Math.round(inputSelling * 100)
      variantSalePricePaise = null
    } else if (inputActual !== null && inputActual > 0) {
      variantPricePaise = Math.round(inputActual * 100)
      variantSalePricePaise = null
    }

    const effectiveSizes: string[] = Array.isArray(sizes) && sizes.length > 0 ? sizes : ['Free Size']
    const effectiveFeedingZip = Boolean(hasFeedingZip)
    const effectiveZipPrice = Number(feedingZipPrice) >= 0 ? Number(feedingZipPrice) : 200
    const zipPricePaise = Math.round(effectiveZipPrice * 100)

    const finalDescription = serializeProductDescription(description || '', {
      hasFeedingZip: effectiveFeedingZip,
      feedingZipPrice: effectiveZipPrice,
      sizes: effectiveSizes,
    })

    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now()}`
    
    // Auto-generate sequential HEW SKU if not provided
    let baseSku = sku?.trim()?.toUpperCase()
    if (!baseSku) {
      const existingHewVariants = await prisma.productVariant.findMany({
        where: { sku: { startsWith: 'HEW' } },
        select: { sku: true },
      })
      baseSku = generateNextHewSku(existingHewVariants.map((v) => v.sku))
    }

    // Generate variants for each size (and feeding zip add-on if enabled)
    const variantsToCreate: any[] = []
    const parsedStock = stockQuantity !== undefined && stockQuantity !== null && stockQuantity !== ''
      ? Number(stockQuantity)
      : 10
    const safeStock = isNaN(parsedStock) || parsedStock < 0 ? 0 : parsedStock
    const qtyPerVariant = effectiveSizes.length > 0 ? Math.floor(safeStock / effectiveSizes.length) : safeStock

    effectiveSizes.forEach((sz) => {
      const cleanSz = sz.replace(/[^a-zA-Z0-9]/g, '')
      const targetSku = effectiveSizes.length === 1 && cleanSz === 'FreeSize' && !effectiveFeedingZip
        ? baseSku
        : `${baseSku}-${cleanSz}`

      // Standard variant for this size
      variantsToCreate.push({
        sku: targetSku,
        size: sz,
        color: 'Standard',
        price: variantPricePaise,
        salePrice: variantSalePricePaise,
        stockQuantity: qtyPerVariant,
      })

      // Add-on variant with mother feeding zip if enabled
      if (effectiveFeedingZip) {
        variantsToCreate.push({
          sku: `${baseSku}-${cleanSz}-ZIP`,
          size: sz,
          color: 'Feeding Zip',
          price: variantPricePaise + zipPricePaise,
          salePrice: variantSalePricePaise ? variantSalePricePaise + zipPricePaise : null,
          stockQuantity: qtyPerVariant,
        })
      }
    })

    // Pre-check for base SKU or variant SKU collisions to prevent database crashes
    let candidateSkus = variantsToCreate.map((v) => v.sku)
    let existingVariant = await prisma.productVariant.findFirst({
      where: {
        OR: [
          { sku: { in: candidateSkus } },
          { sku: baseSku },
          { sku: { startsWith: `${baseSku}-` } },
        ],
      },
      select: { sku: true, product: { select: { name: true } } },
    })

    // If an auto-assigned or default HEW SKU collided, auto-advance to next free SKU
    if (existingVariant && (!sku?.trim() || baseSku.startsWith('HEW-'))) {
      const allHewVariants = await prisma.productVariant.findMany({
        where: { sku: { startsWith: 'HEW' } },
        select: { sku: true },
      })
      baseSku = generateNextHewSku(allHewVariants.map((v) => v.sku))

      variantsToCreate.length = 0
      effectiveSizes.forEach((sz) => {
        const cleanSz = sz.replace(/[^a-zA-Z0-9]/g, '')
        const targetSku = effectiveSizes.length === 1 && cleanSz === 'FreeSize' && !effectiveFeedingZip
          ? baseSku
          : `${baseSku}-${cleanSz}`

        variantsToCreate.push({
          sku: targetSku,
          size: sz,
          color: 'Standard',
          price: variantPricePaise,
          salePrice: variantSalePricePaise,
          stockQuantity: qtyPerVariant,
        })

        if (effectiveFeedingZip) {
          variantsToCreate.push({
            sku: `${baseSku}-${cleanSz}-ZIP`,
            size: sz,
            color: 'Feeding Zip',
            price: variantPricePaise + zipPricePaise,
            salePrice: variantSalePricePaise ? variantSalePricePaise + zipPricePaise : null,
            stockQuantity: qtyPerVariant,
          })
        }
      })

      // Re-verify after auto-advancing
      candidateSkus = variantsToCreate.map((v) => v.sku)
      existingVariant = await prisma.productVariant.findFirst({
        where: {
          OR: [
            { sku: { in: candidateSkus } },
            { sku: baseSku },
            { sku: { startsWith: `${baseSku}-` } },
          ],
        },
        select: { sku: true, product: { select: { name: true } } },
      })
    }

    if (existingVariant) {
      return NextResponse.json(
        {
          error: `SKU "${baseSku}" is already taken by "${existingVariant.product?.name || 'another product'}". Please choose a unique SKU.`,
        },
        { status: 400 }
      )
    }

    // Create product with all generated variants
    const product = await prisma.product.create({
      data: {
        name,
        slug,
        description: finalDescription,
        categoryId: categoryId || null,
        variants: {
          create: variantsToCreate,
        },
      },
      include: {
        category: true,
        variants: true,
      },
    })

    // Process up to 4 images
    const imageList: string[] = []
    if (Array.isArray(images)) {
      for (const img of images) {
        if (typeof img === 'string' && img.trim()) {
          imageList.push(img.trim())
        }
      }
    } else if (imageUrl && typeof imageUrl === 'string' && imageUrl.trim()) {
      imageList.push(imageUrl.trim())
    }

    const seenMediaAssetIds = new Set<string>()
    for (let i = 0; i < Math.min(imageList.length, 4); i++) {
      const url = imageList[i]
      let mediaAsset = await prisma.mediaAsset.findFirst({
        where: { secureUrl: url },
      })

      if (!mediaAsset) {
        mediaAsset = await prisma.mediaAsset.create({
          data: {
            publicId: `prod_${product.id}_${i}_${Date.now()}`,
            secureUrl: url,
            altText: `${name} - View ${i + 1}`,
          },
        })
      }

      if (!seenMediaAssetIds.has(mediaAsset.id)) {
        seenMediaAssetIds.add(mediaAsset.id)
        await prisma.productMedia.create({
          data: {
            productId: product.id,
            mediaAssetId: mediaAsset.id,
            sortOrder: i,
          },
        })
      }
    }

    const fullProduct = await prisma.product.findUnique({
      where: { id: product.id },
      include: {
        category: true,
        variants: true,
        media: {
          include: { mediaAsset: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    })

    return NextResponse.json({ success: true, product: fullProduct })
  } catch (error: any) {
    console.error('Create product error:', error)
    if (error?.code === 'P2002') {
      return NextResponse.json(
        { error: 'A product with this SKU or slug already exists. Please choose a unique SKU.' },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: error?.message === 'FORBIDDEN' ? 'Access denied' : (error?.message || 'Failed to create product') },
      { status: error?.message === 'FORBIDDEN' ? 403 : 500 }
    )
  }
}
