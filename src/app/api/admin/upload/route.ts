import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/backend/db/prisma'
import { requireAdmin } from '@/backend/auth/session'
import { validateCsrf, csrfErrorResponse } from '@/lib/csrf'
import { v2 as cloudinary } from 'cloudinary'
import { getEnv } from '@/lib/env'

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10MB

export async function POST(req: NextRequest) {
  try {
    if (!validateCsrf(req)) {
      return csrfErrorResponse()
    }

    await requireAdmin()

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || 'ijjxhluh'
    const apiKey = process.env.CLOUDINARY_API_KEY || '914498376192854'
    const apiSecret = process.env.CLOUDINARY_API_SECRET || 'YjcVKdhe2ZgymKUAxyp5__-8RFg'

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    })

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const altText = (formData.get('altText') as string) || 'Boutique asset'

    if (!file) {
      return NextResponse.json({ error: 'No image file uploaded' }, { status: 400 })
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file format. Allowed types: JPEG, PNG, WebP, SVG.' },
        { status: 400 }
      )
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'File size exceeds maximum permitted limit (10MB)' },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Upload directly to Cloudinary CDN so database stays lightweight
    const uploadResult = await new Promise<any>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'hemas_boutique',
          resource_type: 'image',
        },
        (error, result) => {
          if (error) reject(error)
          else resolve(result)
        }
      )
      stream.end(buffer)
    })

    const secureUrl = uploadResult.secure_url
    const publicId = uploadResult.public_id

    // Persist MediaAsset in database
    const mediaAsset = await prisma.mediaAsset.create({
      data: {
        publicId,
        secureUrl,
        altText,
      },
    })

    return NextResponse.json({
      success: true,
      mediaAsset: {
        id: mediaAsset.id,
        secureUrl: mediaAsset.secureUrl,
        publicId: mediaAsset.publicId,
        altText: mediaAsset.altText,
      },
    })
  } catch (error: any) {
    console.error('Media upload error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to upload media asset' },
      { status: 500 }
    )
  }
}
