import { ADMIN_ROLES, STAFF_ROLES } from '../config';

/** Разделы рабочего пространства — одна конфигурация для шапки и мобильного таб-бара. */
export function workspaceItems(user) {
  const items = [
    {
      id: 'courses',
      to: '/courses',
      label: 'Курсы',
      icon: 'book',
      match: (p) => p.startsWith('/courses') || p.startsWith('/learn'),
    },
    {
      id: 'practice',
      to: '/practice',
      label: 'Практика',
      icon: 'glove',
      match: (p) => p.startsWith('/practice'),
    },
    {
      id: 'analytics',
      to: '/analytics',
      label: 'Аналитика',
      icon: 'chart',
      match: (p) => p.startsWith('/analytics'),
    },
  ];
  if (user && STAFF_ROLES.includes(user.role)) {
    items.push({ id: 'studio', to: '/studio', label: 'Студия', icon: 'studio', match: (p) => p.startsWith('/studio') });
  }
  if (user && ADMIN_ROLES.includes(user.role)) {
    items.push({ id: 'admin', to: '/admin/users', label: 'Пользователи', icon: 'shield', match: (p) => p.startsWith('/admin') });
  }
  return items;
}

/** Основные 3 пункта для мобильного нижнего таб-бара (+ Ассистент + Профиль = ровно 5 вкладок). */
export function mobileTabItems() {
  return workspaceItems(null);
}

export function initials(user) {
  const source = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username;
  return source.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export const ROLE_LABELS = { student: 'Студент', instructor: 'Преподаватель', admin: 'Администратор' };
