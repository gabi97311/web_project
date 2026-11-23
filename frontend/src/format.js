/** Русские окончания: plural(5, ['урок', 'урока', 'уроков']) → «5 уроков». */
export function plural(n, forms) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  const form = a > 10 && a < 20 ? forms[2] : b > 1 && b < 5 ? forms[1] : b === 1 ? forms[0] : forms[2];
  return `${n} ${form}`;
}

export const LESSONS = ['урок', 'урока', 'уроков'];
export const MODULES = ['модуль', 'модуля', 'модулей'];
