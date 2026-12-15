import assert from 'node:assert/strict'
import { test, vi } from 'vitest'
import { refreshSession } from './api.js'

test('refresh sends JSON through the Production request size guard', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
    assert.equal(url, '/api/auth/refresh')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.equal(options.headers['X-AskMyDocs-Session'], '1')
    assert.equal(options.credentials, 'include')
    assert.equal(options.body, '{}')
    return Response.json({ access_token: 'synthetic', user: null })
  })
  try {
    await refreshSession()
    assert.equal(fetch.mock.calls.length, 1)
  } finally {
    fetch.mockRestore()
  }
})