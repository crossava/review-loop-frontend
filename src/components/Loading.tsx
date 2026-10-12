/** Состояние загрузки данных экрана. */
export function Loading({ label = 'Загружаем…' }: { label?: string }) {
  return (
    <p className="loading" role="status" aria-busy="true">
      {label}
    </p>
  )
}
