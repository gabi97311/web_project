import Icon from './Icon';

export function CourseGridSkeleton({ count = 3 }) {
  return (
    <div className="cgrid" aria-busy="true" aria-label="Загрузка курсов">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skel-card" aria-hidden="true">
          <div className="skel skel--top" />
          <div className="skel-card__body">
            <div className="skel skel--line skel--w60" />
            <div className="skel skel--line skel--w85" />
            <div className="skel skel--bar" />
            <div className="skel skel--line skel--w40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CourseDetailSkeleton() {
  return (
    <div className="container page" aria-busy="true" aria-label="Загрузка курса">
      <div className="skel skel--line skel--w30" style={{ marginBottom: 20 }} />
      <div className="course">
        <div>
          <div className="skel skel--title" />
          <div className="skel skel--line skel--w85" />
          <div className="skel skel--line skel--w60" />
          <div className="skel skel--btn" style={{ marginTop: 20 }} />
        </div>
        <div className="skel skel--cover" />
      </div>
      <div className="skel skel--row" />
      <div className="skel skel--row" />
    </div>
  );
}

export function LessonSkeleton() {
  return (
    <div className="lesson" aria-busy="true" aria-label="Загрузка урока">
      <div className="skel skel--line skel--w40" style={{ marginBottom: 16 }} />
      <div className="lesson__grid">
        <div className="lesson__main">
          <div className="skel skel--line skel--w30" style={{ marginBottom: 12 }} />
          <div className="skel skel--title" style={{ marginBottom: 20 }} />
          <div className="skel skel--cover" style={{ marginBottom: 20 }} />
          <div className="skel skel--line skel--w85" />
          <div className="skel skel--line skel--w60" />
        </div>
        <div className="lesson__side">
          <div className="skel skel--row" />
          <div className="skel skel--row" />
          <div className="skel skel--row" />
        </div>
      </div>
    </div>
  );
}

export function RowsSkeleton({ count = 4 }) {
  return (
    <div className="rows" aria-busy="true" aria-label="Загрузка списка">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skel skel--row" aria-hidden="true" />
      ))}
    </div>
  );
}

export function EmptyState({ icon = 'book', title, description, action }) {
  return (
    <div className="empty-state" role="status">
      <span className="empty-state__icon" aria-hidden="true">
        <Icon name={icon} size={28} />
      </span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}
