import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'

import { App } from './App'

test('приложение показывает своё название', async () => {
  render(<App />)

  expect(await screen.findByText('ReviewLoop')).toBeInTheDocument()
})
