import type { Page } from '@playwright/test'

export interface DriveFileFixture {
  id: string
  name: string
  mimeType: string
  sizeBytes: number
  body?: string | Buffer
}

export interface MockGoogleDriveState {
  files: Record<string, DriveFileFixture>
  mediaStatus?: Record<string, number>
  picks: Array<string | null>
  mediaRequests: string[]
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, OPTIONS'
}

export async function mockGoogleDrive(page: Page, files: DriveFileFixture[] = []) {
  const state: MockGoogleDriveState = {
    files: Object.fromEntries(files.map(file => [file.id, file])),
    mediaStatus: {},
    picks: [],
    mediaRequests: []
  }

  await page.addInitScript(() => {
    const queue: Array<string | null> = []
    const constants = {
      ViewId: { DOCS: 'docs' },
      Action: { PICKED: 'picked', CANCEL: 'cancel' },
      Response: { ACTION: 'action', DOCUMENTS: 'docs' }
    }
    class DocsView {
      setMimeTypes(_mimes: string) { return this }
      setIncludeFolders(_include: boolean) { return this }
    }
    class DocsUploadView {
      setIncludeFolders(_include: boolean) { return this }
    }
    class PickerBuilder {
      private callback: ((data: Record<string, unknown>) => void) | null = null
      setDeveloperKey(_key: string) { return this }
      setAppId(_appId: string) { return this }
      setOAuthToken(_token: string) { return this }
      setOrigin(_origin: string) { return this }
      addView(_view: unknown) { return this }
      setCallback(callback: (data: Record<string, unknown>) => void) { this.callback = callback; return this }
      build() {
        const callback = () => this.callback
        return {
          setVisible: (visible: boolean) => {
            if (!visible) return
            const next = queue.shift()
            const cb = callback()
            if (next == null) {
              cb?.({ [constants.Response.ACTION]: constants.Action.CANCEL })
              return
            }
            cb?.({
              [constants.Response.ACTION]: constants.Action.PICKED,
              [constants.Response.DOCUMENTS]: [{ id: next }]
            })
          }
        }
      }
    }
    const oauth2 = {
      initTokenClient: (config: { callback: (response: { access_token: string; expires_in: number }) => void }) => ({
        requestAccessToken: () => config.callback({ access_token: 'drive-test-token', expires_in: 3600 })
      })
    }
    ;(window as unknown as { google: unknown }).google = {
      accounts: {
        id: { initialize() {}, renderButton() {} },
        oauth2
      },
      picker: { PickerBuilder, DocsView, DocsUploadView, ...constants }
    }
    ;(window as unknown as { __drivePicker: { queue: Array<string | null> } }).__drivePicker = { queue }
  })

  await page.route(url => url.hostname === 'www.googleapis.com' && url.pathname.startsWith('/drive/v3/files/'), async route => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS_HEADERS })
      return
    }
    const url = new URL(request.url())
    const fileId = decodeURIComponent(url.pathname.split('/').pop() ?? '')
    const file = state.files[fileId]
    if (url.searchParams.get('alt') === 'media') {
      state.mediaRequests.push(fileId)
      const status = state.mediaStatus?.[fileId]
      if (!file || status) {
        const code = status ?? 404
        await route.fulfill({
          status: code,
          headers: { ...CORS_HEADERS, 'content-type': 'application/json' },
          body: JSON.stringify({ error: { message: code === 404 ? 'File not found' : 'Access denied' } })
        })
        return
      }
      const body = file.body ?? 'fake-audio-bytes'
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, 'content-type': file.mimeType },
        body
      })
      return
    }
    if (!file) {
      await route.fulfill({
        status: 404,
        headers: { ...CORS_HEADERS, 'content-type': 'application/json' },
        body: JSON.stringify({ error: { message: 'File not found' } })
      })
      return
    }
    await route.fulfill({
      status: 200,
      headers: { ...CORS_HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify({ id: file.id, name: file.name, mimeType: file.mimeType, size: String(file.sizeBytes) })
    })
  })

  return {
    state,
    async queuePick(fileId: string | null) {
      await page.evaluate(id => {
        const picker = (window as unknown as { __drivePicker: { queue: Array<string | null> } }).__drivePicker
        picker.queue.push(id)
      }, fileId)
    }
  }
}
