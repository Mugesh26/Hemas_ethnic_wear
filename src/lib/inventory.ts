import { Prisma } from '@prisma/client'

/**
 * Decrements stock for the purchased variant and keeps its sibling Standard / Feeding Zip
 * variant for the same physical size in sync (clamped at 0 so stock never goes negative).
 */
export async function decrementVariantStock(
  tx: Prisma.TransactionClient,
  variantId: string,
  quantity: number
): Promise<void> {
  if (!variantId || quantity <= 0) return

  const variant = await tx.productVariant.findUnique({
    where: { id: variantId },
    select: { id: true, productId: true, size: true, color: true, stockQuantity: true },
  })
  if (!variant) return

  const nextStock = Math.max(0, variant.stockQuantity - quantity)
  await tx.productVariant.update({
    where: { id: variant.id },
    data: { stockQuantity: nextStock },
  })

  if (variant.size && (variant.color === 'Standard' || variant.color === 'Feeding Zip')) {
    const siblingColor = variant.color === 'Standard' ? 'Feeding Zip' : 'Standard'
    const sibling = await tx.productVariant.findFirst({
      where: {
        productId: variant.productId,
        size: variant.size,
        color: siblingColor,
      },
      select: { id: true, stockQuantity: true },
    })

    if (sibling) {
      await tx.productVariant.update({
        where: { id: sibling.id },
        data: { stockQuantity: Math.max(0, sibling.stockQuantity - quantity) },
      })
    }
  }
}
