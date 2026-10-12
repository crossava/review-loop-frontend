/** Состояние загрузки данных экрана. */
export function Loading() {
  return (
    <p className="loading" role="status" aria-busy="true">
      Загружаем…
    </p>
  )
}
