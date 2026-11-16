/**
 * Automatically resizes and compresses image files in the browser before upload.
 * Reduces 5MB–15MB smartphone camera photos down to ~250KB–400KB high quality web images.
 * Keeps uploads ultra-fast and prevents Vercel 4.5MB Payload Too Large errors.
 */
export async function compressImageClient(
  file: File,
  maxDimension: number = 1920,
  quality: number = 0.85
): Promise<File> {
  // If not an image or SVG, or already small (< 500KB), return as is
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size < 500 * 1024) {
    return file
  }

  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        let width = img.width
        let height = img.height

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width)
            width = maxDimension
          } else {
            width = Math.round((width * maxDimension) / height)
            height = maxDimension
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height

        const ctx = canvas.getContext('2d')
        if (!ctx) {
          return resolve(file)
        }

        // Draw image onto canvas
        ctx.drawImage(img, 0, 0, width, height)

        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              return resolve(file)
            }
            const cleanName = file.name.replace(/\.[^.]+$/, outputType === 'image/jpeg' ? '.jpg' : '.png')
            const compressedFile = new File([blob], cleanName, {
              type: outputType,
              lastModified: Date.now(),
            })
            resolve(compressedFile)
          },
          outputType,
          quality
        )
      }
      img.onerror = () => resolve(file)
      img.src = e.target?.result as string
    }
    reader.onerror = () => resolve(file)
    reader.readAsDataURL(file)
  })
}

