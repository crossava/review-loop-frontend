import { afterEach, expect, test, vi } from 'vitest'

import { saveBlob } from './download'

afterEach(() => {
  vi.useRealTimers()
})

test('saveBlob скачивает файл под заданным именем и освобождает ссылку не сразу', () => {
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:file-1')
  URL.revokeObjectURL = vi.fn()
  const clicked: { href: string; download: string }[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push({ href: this.href, download: this.download })
  })
  const blob = new Blob(['xlsx'])

  saveBlob(blob, 'Курсовые работы.xlsx')

  expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
  expect(clicked).toEqual([{ href: 'blob:file-1', download: 'Курсовые работы.xlsx' }])
  expect(document.querySelector('a[download]')).toBeNull()
  // синхронный revoke отменяет загрузку в Firefox и Safari
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()

  vi.advanceTimersByTime(1000)

  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:file-1')
})
