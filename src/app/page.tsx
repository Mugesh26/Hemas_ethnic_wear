'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import BrandLogo from '@/components/BrandLogo'
import Footer from '@/components/Footer'
import {
  ShoppingBag,
  User,
  LogOut,
  Search,
  Sparkles,
  CheckCircle,
  Heart,
  ChevronRight,
  ShieldCheck,
  Package,
  Layers,
  Phone,
  Clock,
  X,
  Plus,
  Minus
} from 'lucide-react'
import { parseProductDescription, getProductTotalStock } from '@/lib/productMeta'
import HeroSlider from '@/components/HeroSlider'
import { DEFAULT_STOREFRONT_CONFIG, StorefrontConfig } from '@/lib/storefrontConfig'

type Product = {
  id: string
  name: string
  slug: string
  description: string | null
  category: { id: string; name: string; slug: string } | null
  variants: Array<{
    id: string
    sku: string
    size?: string | null
    color?: string | null
    price: number
    salePrice: number | null
    stockQuantity: number
  }>
  media: Array<{
    mediaAsset: { secureUrl: string; altText: string | null }
  }>
}

type Category = {
  id: string
  name: string
  slug: string
  _count?: { products: number }
}

export default function StorefrontPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [cartCount, setCartCount] = useState(0)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [modalQuantity, setModalQuantity] = useState(1)
  const [addingToCart, setAddingToCart] = useState<string | null>(null)
  const [storefrontConfig, setStorefrontConfig] = useState<StorefrontConfig>(DEFAULT_STOREFRONT_CONFIG)

  // Fetch current user, categories, and products
  useEffect(() => {
    async function loadData() {
      try {
        // Fetch current user
        const meRes = await fetch('/api/auth/me')
        const meData = await meRes.json()
        if (meData.user) {
          setUser(meData.user)
        }

        // Fetch categories
        const catRes = await fetch('/api/categories')
        const catData = await catRes.json()
        if (catData.categories) {
          setCategories(catData.categories)
        }

        // Fetch cart items count
        const cartRes = await fetch('/api/cart')
        const cartData = await cartRes.json()
        if (cartData.items) {
          setCartCount(cartData.items.reduce((acc: number, item: any) => acc + item.quantity, 0))
        }

        // Fetch storefront banners & promotion settings
        try {
          const bannersRes = await fetch('/api/site-settings/banners')
          const bannersData = await bannersRes.json()
          if (bannersData.config) {
            setStorefrontConfig(bannersData.config)
          }
        } catch (bannerErr) {
          console.error('Error loading banner settings:', bannerErr)
        }
      } catch (e) {
        console.error('Error loading initial data:', e)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  // Fetch products when category or search changes
  useEffect(() => {
    async function fetchProducts() {
      try {
        const url = new URL('/api/products', window.location.origin)
        if (selectedCategory !== 'all') url.searchParams.set('category', selectedCategory)
        if (searchQuery.trim()) url.searchParams.set('search', searchQuery.trim())

        const res = await fetch(url.toString())
        const data = await res.json()
        if (data.products) {
          setProducts(data.products)
        }
      } catch (e) {
        console.error('Error fetching products:', e)
      }
    }
    fetchProducts()
  }, [selectedCategory, searchQuery])

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const handleAddToCart = async (variantId: string, quantity = 1, productName = 'Item') => {
    setAddingToCart(variantId)
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId, quantity }),
      })

      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          router.push('/login?redirect=/')
          return
        }
        throw new Error(data.error || 'Failed to add to cart')
      }

      setCartCount((prev) => prev + quantity)
      showToast(`Added "${productName}" to your cart!`)
      if (selectedProduct) setSelectedProduct(null)
    } catch (err: any) {
      showToast(err.message || 'Error adding to cart')
    } finally {
      setAddingToCart(null)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  const formatPrice = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN')}`
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFBF7] text-[#2D2421]">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#8A1A38] text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-slide-up border border-[#A8284C]">
          <CheckCircle className="w-5 h-5 text-amber-300" />
          <span className="text-sm font-medium">{toastMessage}</span>
          <Link
            href="/cart"
            className="ml-2 text-xs bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-lg font-semibold transition-colors"
          >
            View Cart
          </Link>
        </div>
      )}

      {/* Top Announcement Bar */}
      {storefrontConfig?.announcement?.enabled !== false && (
        <div className="bg-gradient-to-r from-[#6D152D] via-[#8A1A38] to-[#6D152D] text-white text-[11px] sm:text-xs font-medium py-2 px-4 text-center tracking-wide flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-b border-[#A8284C]/40 shadow-xs">
          <span className="flex items-center gap-1.5 font-medium">
            {storefrontConfig?.announcement?.text || "✨ Grand Festive Edit: Special Discounts on Authentic Pure Kanchipuram Silks & Bridal Wear"}
          </span>
          {storefrontConfig?.announcement?.couponCode && (
            <span className="inline-flex items-center gap-1 bg-amber-400 text-zinc-950 font-bold px-2 py-0.5 rounded text-[10px] tracking-wider uppercase shadow-xs">
              Code: {storefrontConfig.announcement.couponCode}
            </span>
          )}
          {storefrontConfig?.announcement?.phone && (
            <>
              <span className="hidden sm:inline opacity-60">|</span>
              <a
                href={`tel:+91${storefrontConfig.announcement.phone.replace(/[^0-9]/g, '')}`}
                className="hidden sm:inline-flex items-center gap-1 hover:underline font-semibold text-amber-300"
              >
                <Phone className="w-3 h-3" />
                <span>Boutique: {storefrontConfig.announcement.phone}</span>
              </a>
            </>
          )}
        </div>
      )}

      {/* Main Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#F0E4D8] shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <BrandLogo size="md" variant="light" href="/" subtitle="Women's Tex Valley" />

          {/* Search bar */}
          <div className="hidden md:flex flex-1 max-w-md mx-6">
            <div className="relative w-full">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Designer Kurtis, Feeding Wear, Ethnic Suits..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-[#FAF6F0] border border-[#E8DACD] rounded-full focus:outline-none focus:ring-2 focus:ring-[#8A1A38] focus:bg-white transition-all placeholder-[#9E8B82]"
              />
              <Search className="w-4 h-4 text-[#9E8B82] absolute left-3.5 top-3" />
            </div>
          </div>

          {/* Action Links */}
          <div className="flex items-center gap-3 sm:gap-5">
            {user ? (
              <div className="flex items-center gap-3">
                <Link
                  href="/orders"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#5A453D] hover:text-[#8A1A38] py-1.5 px-3 rounded-lg hover:bg-[#FAF4EC] transition-colors"
                >
                  <Package className="w-4 h-4" />
                  <span className="hidden sm:inline">My Orders</span>
                </Link>

                <div className="hidden lg:flex items-center gap-2 text-xs font-medium text-[#7A6458] bg-[#FAF4EC] py-1.5 px-3 rounded-full border border-[#EBDDD2]">
                  <User className="w-3.5 h-3.5 text-[#8A1A38]" />
                  <span>Hello, {user.firstName || 'Shopper'}</span>
                </div>

                {/* Admin Portal Link if staff */}
                {(user.role === 'SUPER_ADMIN' || user.role === 'STAFF') && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-1 text-xs font-semibold bg-amber-100 text-amber-900 hover:bg-amber-200 py-1.5 px-3 rounded-lg border border-amber-300 transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                    <span className="hidden sm:inline">Admin Panel</span>
                  </Link>
                )}

                <button
                  onClick={handleLogout}
                  title="Sign Out"
                  className="p-2 text-[#7A6458] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="text-xs font-semibold text-white bg-[#8A1A38] hover:bg-[#6D152D] py-2 px-4 rounded-xl shadow-sm transition-colors"
              >
                Sign In
              </Link>
            )}

            {/* Cart Icon & Badge */}
            <Link
              href="/cart"
              className="relative p-2.5 bg-[#8A1A38]/5 hover:bg-[#8A1A38]/10 text-[#8A1A38] rounded-xl border border-[#8A1A38]/15 transition-all flex items-center gap-2"
            >
              <ShoppingBag className="w-5 h-5" />
              <span className="hidden sm:inline text-xs font-bold">Cart</span>
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-[#8A1A38] text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center shadow-md animate-scale-in">
                  {cartCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Dynamic Hero Banner Slideshow */}
      <HeroSlider
        slides={storefrontConfig?.heroSlides || DEFAULT_STOREFRONT_CONFIG.heroSlides}
        onSelectCategory={(slug) => setSelectedCategory(slug)}
      />

      {/* Main Catalog Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Collection Spotlight Header */}
        {storefrontConfig?.spotlight?.enabled !== false && (
          <div className="mb-8 p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-[#FAF4EC] via-white to-[#FAF4EC] border border-[#EADBCE] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#8A1A38]/10 text-[#8A1A38] text-xs font-bold uppercase tracking-wider mb-2">
                <Sparkles className="w-3.5 h-3.5 text-[#8A1A38]" />
                {storefrontConfig?.spotlight?.tag || 'Artisanal Spotlight'}
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#3B1522]">
                {storefrontConfig?.spotlight?.title || 'New Festive Arrivals'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-[#7A6458] leading-relaxed">
                {storefrontConfig?.spotlight?.subtitle || 'Explore our latest boutique masterpieces, woven to perfection for every celebration.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setSelectedCategory('designer-kurtis')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#8A1A38] text-white hover:bg-[#6D152D] transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span>Designer Kurtis</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setSelectedCategory('maternity-feeding-wear')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white text-[#8A1A38] border border-[#8A1A38]/30 hover:bg-[#FAF4EC] transition-colors cursor-pointer"
              >
                Feeding Zip Wear
              </button>
            </div>
          </div>
        )}
        {/* Category Pills Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#EADBD0] pb-4 mb-8 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 min-w-max">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#8A1A38] text-white shadow-sm'
                  : 'bg-white text-[#6B574F] hover:bg-[#F2E7DC] border border-[#E2D2C4]'
              }`}
            >
              All Creations ({products.length})
            </button>

            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.slug)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  selectedCategory === cat.slug
                    ? 'bg-[#8A1A38] text-white shadow-sm'
                    : 'bg-white text-[#6B574F] hover:bg-[#F2E7DC] border border-[#E2D2C4]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Products Grid */}
        {products.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-2xl border border-[#EADBD0]">
            <Layers className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-[#4A1525]">No products found</h3>
            <p className="text-xs text-[#8A7268] mt-1">Try adjusting your search or category filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {products.map((product) => {
              const variant = product.variants[0]
              const price = variant?.price || 0
              const salePrice = variant?.salePrice
              const image =
                product.media[0]?.mediaAsset?.secureUrl ||
                'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80'
              const totalStock = getProductTotalStock(product.variants)
              const inStock = totalStock > 0

              const { cleanDescription, meta } = parseProductDescription(product.description)

              return (
                <div
                  key={product.id}
                  className="group bg-white rounded-2xl overflow-hidden border border-[#EADBCE] hover:border-[#8A1A38]/30 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col"
                >
                  {/* Image Container */}
                  <div
                    onClick={() => router.push(`/products/${product.id}`)}
                    className="relative aspect-4/5 bg-[#F5EFE8] overflow-hidden cursor-pointer"
                  >
                    <img
                      src={image}
                      alt={product.name}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                    {product.category && (
                      <span className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider">
                        {product.category.name}
                      </span>
                    )}
                    <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5">
                      {salePrice && (
                        <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                          Save {Math.round(((price - salePrice) / price) * 100)}%
                        </span>
                      )}
                      {meta.hasFeedingZip && (
                        <span className="bg-white/90 backdrop-blur-md text-rose-800 border border-rose-200 text-[9px] font-bold px-2 py-0.5 rounded-full shadow-xs">
                          🤱 Feed Zip
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Content Container */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3
                        onClick={() => router.push(`/products/${product.id}`)}
                        className="font-serif text-lg font-bold text-[#3B1522] group-hover:text-[#8A1A38] transition-colors line-clamp-1 cursor-pointer"
                      >
                        {product.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#7A6458] line-clamp-2 leading-relaxed">
                        {cleanDescription || 'Pure artisanal ethnic masterpiece.'}
                      </p>
                    </div>

                    <div className="mt-4 pt-4 border-t border-[#F2E8DF] flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-bold text-[#8A1A38]">
                            {formatPrice(salePrice || price)}
                          </span>
                          {salePrice && (
                            <span className="text-xs text-[#9E8B82] line-through">
                              {formatPrice(price)}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-semibold block ${
                            inStock ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {inStock ? `● In Stock (${totalStock} left)` : '● Out of Stock'}
                        </span>
                      </div>

                      <button
                        onClick={() => router.push(`/products/${product.id}`)}
                        className="flex items-center gap-1.5 bg-[#8A1A38] hover:bg-[#6D152D] text-white px-3.5 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer shadow-sm"
                      >
                        <span>Select Size →</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {/* Product Quick View Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[#E8DACD] relative animate-scale-in">
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/80 hover:bg-white text-zinc-600 hover:text-black z-10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="flex flex-col bg-[#F5EFE8] p-4">
                <div className="aspect-square rounded-2xl overflow-hidden bg-white shadow-xs">
                  <img
                    src={
                      selectedProduct.media[selectedImageIndex]?.mediaAsset?.secureUrl ||
                      selectedProduct.media[0]?.mediaAsset?.secureUrl ||
                      'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80'
                    }
                    alt={selectedProduct.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                {selectedProduct.media && selectedProduct.media.length > 1 && (
                  <div className="flex items-center gap-2 mt-3 overflow-x-auto pb-1">
                    {selectedProduct.media.map((m, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedImageIndex(idx)}
                        className={`w-12 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          selectedImageIndex === idx
                            ? 'border-[#8A1A38] scale-105 shadow-sm'
                            : 'border-white/80 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={m.mediaAsset?.secureUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-6 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#8A1A38] tracking-wider">
                    {selectedProduct.category?.name || 'Boutique Collection'}
                  </span>
                  <h3 className="font-serif text-xl font-bold text-[#3B1522] mt-1">
                    {selectedProduct.name}
                  </h3>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-2xl font-bold text-[#8A1A38]">
                      {formatPrice(
                        selectedProduct.variants[0]?.salePrice ||
                          selectedProduct.variants[0]?.price ||
                          0
                      )}
                    </span>
                    {selectedProduct.variants[0]?.salePrice && (
                      <span className="text-sm text-zinc-400 line-through">
                        {formatPrice(selectedProduct.variants[0]?.price || 0)}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-[#6B574F] leading-relaxed">
                    {selectedProduct.description || 'Authentic designer couture crafted with care.'}
                  </p>
                  <div className="mt-3 text-[11px] text-zinc-500">
                    SKU: <span className="font-mono">{selectedProduct.variants[0]?.sku}</span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#F0E4D8]">
                  <div className="flex items-center gap-3 mb-4">
                    <span className="text-xs font-semibold text-[#5A453D]">Quantity:</span>
                    <div className="flex items-center border border-[#E0D0C2] rounded-lg">
                      <button
                        onClick={() => setModalQuantity(Math.max(1, modalQuantity - 1))}
                        className="p-1.5 text-zinc-600 hover:text-black cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-bold">{modalQuantity}</span>
                      <button
                        type="button"
                        disabled={(selectedProduct.variants[0]?.stockQuantity ?? 0) <= 0}
                        onClick={() =>
                          setModalQuantity(
                            Math.min(
                              Math.max(1, selectedProduct.variants[0]?.stockQuantity ?? 0),
                              modalQuantity + 1
                            )
                          )
                        }
                        className="p-1.5 text-zinc-600 hover:text-black cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={(selectedProduct.variants[0]?.stockQuantity ?? 0) <= 0}
                    onClick={() =>
                      selectedProduct.variants[0] &&
                      handleAddToCart(
                        selectedProduct.variants[0].id,
                        modalQuantity,
                        selectedProduct.name
                      )
                    }
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm text-white bg-[#8A1A38] hover:bg-[#6D152D] shadow-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>
                      {(selectedProduct.variants[0]?.stockQuantity ?? 0) <= 0
                        ? 'Out of Stock'
                        : `Add ${modalQuantity} to Cart`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <Footer />
    </div>
  )
}
