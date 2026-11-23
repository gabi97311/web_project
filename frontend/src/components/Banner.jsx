import { useState } from 'react';
import Icon from './Icon';

const SLIDES = [
  { title: 'Новые уроки в Академии', text: 'Продолжайте изучать жестовый язык в своём темпе.' },
  { title: 'Понемногу каждый день', text: 'Один урок в день — и через месяц заметный результат.' },
  { title: 'Практика с перчаткой', text: 'Интерактивные уроки проверяют жесты вместе с умной перчаткой.' },
];

function Laptop() {
  return (
    <svg className="banner__laptop" viewBox="0 0 280 190" aria-hidden="true">
      <ellipse cx="140" cy="176" rx="104" ry="9" fill="#0b1240" opacity=".35" />
      <rect x="52" y="10" width="176" height="118" rx="9" fill="#e7ecfb" />
      <rect x="60" y="18" width="160" height="102" rx="5" fill="#1a2a78" />
      <circle cx="140" cy="69" r="19" fill="#3d63ff" />
      <circle cx="140" cy="67" r="8.5" fill="none" stroke="#fff" strokeWidth="3.4" />
      <path d="M141.5 69.5 L148 76" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M30 168 L52 128 H228 L250 168 Z" fill="#c9d2ee" />
      <rect x="112" y="161" width="56" height="4" rx="2" fill="#a2afd9" />
    </svg>
  );
}

export default function Banner() {
  const [i, setI] = useState(0);
  const go = (d) => setI((v) => (v + d + SLIDES.length) % SLIDES.length);
  const s = SLIDES[i];

  return (
    <section className="banner" aria-roledescription="carousel" aria-label="Новости">
      <button className="roundbtn banner__prev" onClick={() => go(-1)} aria-label="Назад">
        <Icon name="chevronLeft" />
      </button>
      <div className="banner__body" aria-live="polite">
        <h2>{s.title}</h2>
        <p>{s.text}</p>
        <Laptop />
      </div>
      <button className="roundbtn banner__next" onClick={() => go(1)} aria-label="Далее">
        <Icon name="chevronRight" />
      </button>
      <div className="banner__dots" aria-hidden="true">
        {SLIDES.map((_, n) => <span key={n} className={n === i ? 'on' : ''} />)}
      </div>
    </section>
  );
}
