import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <main className="shell__main">
      <div className="empty">
        <h1>Такой страницы нет</h1>
        <p>Возможно, ссылка устарела или в адресе опечатка.</p>
        <Link className="btn" to="/">
          На главную
        </Link>
      </div>
    </main>
  )
}
