import type { ReactNode } from 'react'

/** Экран входа: слева — обложка с формуляром-примером, справа — форма. */
export function Gate({ children }: { children: ReactNode }) {
  return (
    <div className="gate">
      <section className="gate__cloth" aria-label="О сервисе">
        <div>
          <h1>ReviewLoop</h1>
          <p>
            Работы выдаются проверяющим по очереди, а оценки и комментарии сами возвращаются в
            таблицу.
          </p>
        </div>
        <ul className="gate__ledger" aria-label="Пример формуляра выдачи">
          <li>
            <span>Отчёт по практике · пример</span>
            <span className="stamp">проверено 09:40</span>
          </li>
          <li>
            <span>Курсовая, гл. 2 · пример</span>
            <span className="stamp">выдана · срок 10:25</span>
          </li>
          <li>
            <span>Эссе о методологии · пример</span>
            <span className="stamp">в очереди</span>
          </li>
        </ul>
      </section>
      <main className="gate__form">{children}</main>
    </div>
  )
}
