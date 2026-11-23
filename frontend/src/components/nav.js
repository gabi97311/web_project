import { STAFF_ROLES } from '../config';

/** Разделы рабочего пространства — одна конфигурация для шапки и мобильного таб-бара. */
export function workspaceItems(user) {
  const items = [
    {
      id: 'learn',
      to: '/courses',
      label: 'Обучение',
      icon: 'book',
      match: (p) => p.startsWith('/courses') || p.startsWith('/learn'),
    },
  ];
  if (user && STAFF_ROLES.includes(user.role)) {
    items.push({ id: 'studio', to: '/studio', label: 'Студия', icon: 'studio', match: (p) => p.startsWith('/studio') });
  }
  return items;
}

export function initials(user) {
  const source = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username;
  return source.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export const ROLE_LABELS = { student: 'Студент', instructor: 'Преподаватель', admin: 'Администратор' };
