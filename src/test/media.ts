import { vi } from 'vitest'

/** Заглушка MediaRecorder: в jsdom записи звука нет. */
export class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = []
  static supported = new Set(['audio/webm;codecs=opus', 'audio/webm'])

  static isTypeSupported(type: string): boolean {
    return FakeMediaRecorder.supported.has(type)
  }

  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null

  constructor(
    readonly stream: MediaStream,
    options?: { mimeType?: string },
  ) {
    this.mimeType = options?.mimeType ?? ''
    FakeMediaRecorder.instances.push(this)
  }

  start(): void {
    this.state = 'recording'
  }

  /** Браузер отдаёт очередной кусок записи. */
  emit(text: string): void {
    this.ondataavailable?.({ data: new Blob([text]) })
  }

  stop(): void {
    if (this.state === 'inactive') return
    this.state = 'inactive'
    this.onstop?.()
  }
}

type Track = { stop: ReturnType<typeof vi.fn> }

/**
 * Подставить MediaRecorder и navigator.mediaDevices. `deny` — имя ошибки, с которой
 * браузер отказывает в микрофоне. Снимается через `removeMedia()` в afterEach.
 */
export function installMedia(options: { deny?: string } = {}) {
  FakeMediaRecorder.instances = []
  FakeMediaRecorder.supported = new Set(['audio/webm;codecs=opus', 'audio/webm'])
  const tracks: Track[] = [{ stop: vi.fn() }]
  const getUserMedia = vi.fn(async () => {
    if (options.deny) throw new DOMException('нет доступа', options.deny)
    return { getTracks: () => tracks } as unknown as MediaStream
  })
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  })
  return { tracks, getUserMedia, recorder: () => FakeMediaRecorder.instances.at(-1)! }
}

export function removeMedia(): void {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
}

/** jsdom не умеет создавать адреса для Blob — нужны для предпрослушивания. */
export function installObjectUrls() {
  const create = vi.fn(() => 'blob:preview')
  const revoke = vi.fn()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke })
  return { create, revoke }
}

export function removeObjectUrls(): void {
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
}
