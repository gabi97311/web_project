import { useEffect, useRef } from 'react';

/**
 * Плавное появление элементов при скролле (.reveal → .is-visible) через IntersectionObserver.
 * Низкий threshold (0.01) + страховка по таймеру гарантируют, что даже высокие секции
 * на мобильных экранах никогда не останутся невидимыми (opacity: 0).
 */
export function useReveal(deps = []) {
  const ref = useRef(null);

  useEffect(() => {
    const root = ref.current || document;
    const nodes = Array.from(root.querySelectorAll('[data-reveal]'));
    if (!nodes.length) return;

    const showAll = () => nodes.forEach((el) => el.classList.add('is-visible'));

    const reduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.motion === 'reduced';

    if (reduced || typeof IntersectionObserver === 'undefined') {
      showAll();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' }
    );

    nodes.forEach((el) => io.observe(el));

    // Страховка: элементы, уже попавшие выше/в видимую область, открываем гарантированно.
    const fallback = setTimeout(() => {
      nodes.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 80) {
          el.classList.add('is-visible');
          io.unobserve(el);
        }
      });
    }, 600);

    return () => {
      clearTimeout(fallback);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}
