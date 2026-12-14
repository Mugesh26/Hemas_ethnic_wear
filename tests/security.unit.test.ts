import test from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { validateCsrf } from '../src/lib/csrf'

test('CSRF protection domain allowlist in production mode', async (t) => {
  const originalEnv = process.env.NODE_ENV
  ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'

  t.after(() => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = originalEnv
  })

  await t.test('blocks untrusted wildcard .vercel.app domains', () => {
    const req = new NextRequest('https://hemasethnicwear.com/api/products', {
      method: 'POST',
      headers: {
        host: 'hemasethnicwear.com',
        origin: 'https://evil-attacker.vercel.app',
      },
    })
    assert.equal(validateCsrf(req), false)
  })

  await t.test('blocks third-party external domains', () => {
    const req = new NextRequest('https://hemasethnicwear.com/api/orders', {
      method: 'POST',
      headers: {
        host: 'hemasethnicwear.com',
        origin: 'https://attacker.com',
      },
    })
    assert.equal(validateCsrf(req), false)
  })

  await t.test('allows custom domain and project Vercel domain', () => {
    const req1 = new NextRequest('https://hemasethnicwear.com/api/products', {
      method: 'POST',
      headers: {
        host: 'hemasethnicwear.com',
        origin: 'https://www.hemasethnicwear.com',
      },
    })
    const req2 = new NextRequest('https://hemasethnicwear.com/api/products', {
      method: 'POST',
      headers: {
        host: 'hemasethnicwear.com',
        origin: 'https://hemas-boutique-ecommerce.vercel.app',
      },
    })
    assert.equal(validateCsrf(req1), true)
    assert.equal(validateCsrf(req2), true)
  })
})
