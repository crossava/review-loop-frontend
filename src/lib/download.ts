/** Сохранить полученный с сервера файл на устройство пользователя. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Не сразу: синхронный revoke отменяет начавшуюся загрузку в Firefox и Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
