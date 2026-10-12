import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// При ненайденном элементе достаточно первой строки — без дампа всего DOM.
configure({
  getElementError: (message) => {
    const error = new Error(message?.split('\n')[0] ?? 'Элемент не найден')
    error.name = 'TestingLibraryElementError'
    return error
  },
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})
