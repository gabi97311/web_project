import { Link } from 'react-router-dom';

/** Хлебные крошки: последний элемент — текущая страница (без ссылки). items: [{ label, to? }] */
export default function Breadcrumbs({ items }) {
  const list = items.filter((it) => it.label);
  return (
    <nav className="crumbs" aria-label="Вы здесь">
      <ol>
        {list.map((it, i) => {
          const last = i === list.length - 1;
          return (
            <li key={`${it.label}-${i}`}>
              {it.to && !last ? (
                <Link to={it.to}>{it.label}</Link>
              ) : (
                <span aria-current={last ? 'page' : undefined}>{it.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
