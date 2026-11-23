import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { APP_NAME, HOME_AUTH } from '../config';
import { useFetch } from '../hooks/useFetch';
import { percentDone, useCourseStats } from '../hooks/useCourseStats';
import CourseCard from '../components/CourseCard';
import Icon from '../components/Icon';
import Logo from '../components/Logo';
import { getProgress } from '../progress';

/* ---------------------------------------------------------------------
   Контент лендинга. Вся копия собрана здесь — удобно править и переводить.
   --------------------------------------------------------------------- */
const NAV = [
  ['#problem', 'Проблема'],
  ['#ecosystem', 'Экосистема'],
  ['#scenarios', 'Сценарии'],
  ['#faq', 'Вопросы'],
];

const PROBLEMS = [
  ['Языковой барьер', 'Жестовый язык знают немногие, поэтому людям с нарушениями слуха и речи сложно быть понятыми в обычной жизни.'],
  ['Мало практики', 'Выучить жесты по книгам и видео трудно: нет обратной связи, правильно ли показан жест.'],
  ['Мир, который нужно «услышать глазами»', 'Людям с нарушением зрения нужна помощь, чтобы понять, что находится вокруг.'],
];

const PRODUCTS = [
  {
    icon: 'glove',
    title: 'Умная перчатка',
    text: 'Датчики считывают жесты и превращают их в слова. AI собирает слова в понятную фразу — текстом и голосом.',
  },
  {
    icon: 'book',
    title: 'Академия',
    text: 'Курсы по жестовому языку и настройке перчатки: видео, конспекты и интерактивная проверка жестов.',
    to: '/courses',
    cta: 'Открыть курсы',
  },
  {
    icon: 'eye',
    title: 'Умное зрение',
    text: '«Ақылды көру»: сфотографируйте предмет — система распознает его и расскажет, что это.',
  },
];

const SCENARIOS = [
  ['Разговор без переводчика', 'Человек показывает жесты в перчатке, собеседник читает или слышит готовую фразу.'],
  ['Учимся вместе', 'Родственники и педагоги осваивают жесты в Академии в удобном темпе.'],
  ['Понять, что вокруг', 'Слабовидящий делает фото — и получает описание предмета.'],
  ['Свои уроки', 'Преподаватель собирает курс из модулей и уроков в Студии.'],
];

const FAQ = [
  ['Что значит Qolqanat?', '«Қолқанат» — «крыло помощи», надёжная опора. Так мы называем экосистему технологий, которые помогают общаться и учиться.'],
  ['Нужна ли перчатка, чтобы учиться?', 'Нет. Теория, видео и конспекты доступны без перчатки. Интерактивные уроки проверяют жесты с помощью перчатки.'],
  ['Нужна ли регистрация?', 'Каталог курсов открыт всем. Чтобы проходить уроки и отмечать прогресс, нужен аккаунт.'],
  ['Где хранится мой прогресс?', 'Отметки «пройдено» сейчас хранятся в вашем браузере, на сервере прогресс пока не ведётся.'],
  ['Можно ли создавать свои курсы?', 'Да, с ролью преподавателя доступна Студия: курсы, модули и уроки с видео.'],
];

function GloveIcon({ size = 28 }) {
  // Пять «пальцев» — сигнатурный знак перчатки.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M5 20V12M9 20V6M13 20V4M17 20V8M21 20v-5" />
    </svg>
  );
}

function ProductIcon({ name }) {
  return name === 'glove' ? <GloveIcon /> : <Icon name={name} size={28} />;
}

/** Иллюстрация героя: жесты → слова → связная фраза (тот же пример, что в API: слова → предложение). */
function FlowCard() {
  return (
    <div className="flow" aria-hidden="true">
      <div className="flow__step">
        <span className="flow__label">Перчатка читает жесты</span>
        <span className="flow__fingers"><i /><i /><i /><i /><i /></span>
      </div>
      <div className="flow__step">
        <span className="flow__label">Слова</span>
        <span className="flow__words"><b>я</b><b>хотеть</b><b>вода</b></span>
      </div>
      <div className="flow__step flow__step--out">
        <span className="flow__label">Фраза от AI-ассистента</span>
        <p>«Я хочу пить, налейте, пожалуйста, воды.»</p>
      </div>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { hash } = useLocation();
  const { data: courses } = useFetch(() => academy.courses.list({ is_published: true, limit: 3 }), []);
  const stats = useCourseStats(courses);
  const done = new Set(Object.keys(user ? getProgress(user.id ?? user.username) : {}));

  const primaryTo = user ? HOME_AUTH : '/register';
  const primaryLabel = user ? 'Перейти к обучению' : 'Начать обучение';

  // Переход по /#faq из других страниц.
  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView();
  }, [hash]);

  return (
    <div id="top">
      {/* 1. Hero */}
      <section className="hero aurora">
        {!user && (
          <header className="lhead">
            <Link to="/" aria-label={APP_NAME}><Logo /></Link>
            <nav className="lhead__nav" aria-label="Разделы страницы">
              {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
            </nav>
            <div className="lhead__actions">
              <Link to="/login" className="btn btn--outline-light btn--sm">Войти</Link>
              <Link to="/register" className="btn btn--gold btn--sm">Регистрация</Link>
            </div>
          </header>
        )}

        <div className="hero__grid">
          <div className="hero__text">
            <p className="hero__eyebrow">Ассистивные технологии</p>
            <h1>Крыло помощи для тех, кого важно услышать и увидеть</h1>
            <p className="hero__lead">
              {APP_NAME} — экосистема для людей с нарушениями слуха, речи и зрения: умная перчатка,
              академия жестового языка и AI-ассистент.
            </p>
            <div className="hero__cta">
              <Link to={primaryTo} className="btn btn--gold">{primaryLabel}</Link>
              <a href="#ecosystem" className="hero__more">Как это работает ↓</a>
            </div>
          </div>
          <FlowCard />
        </div>
      </section>

      {/* 2. Проблема */}
      <section className="lsec" id="problem">
        <div className="lwrap">
          <h2 className="ltitle ltitle--center">Почему это <em>важно</em></h2>
          <ul className="problems">
            {PROBLEMS.map(([title, text]) => (
              <li key={title}><h3>{title}</h3><p>{text}</p></li>
            ))}
          </ul>
        </div>
      </section>

      {/* 3. Экосистема продуктов */}
      <section className="lsec lsec--tint" id="ecosystem">
        <div className="lwrap">
          <h2 className="ltitle ltitle--center">Три продукта — <em>одна экосистема</em></h2>
          <ul className="products">
            {PRODUCTS.map((p) => (
              <li key={p.title}>
                <span className="products__icon"><ProductIcon name={p.icon} /></span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
                {p.to && <Link to={p.to} className="products__link">{p.cta} →</Link>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. Сценарии */}
      <section className="lsec" id="scenarios">
        <div className="lwrap">
          <h2 className="ltitle ltitle--center">Как это <em>используют</em></h2>
          <ol className="scenarios">
            {SCENARIOS.map(([title, text], i) => (
              <li key={title}>
                <span className="scenarios__n">{i + 1}</span>
                <div><h3>{title}</h3><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {courses?.length > 0 && (
        <section className="lsec lsec--tint" id="examples">
          <div className="lwrap">
            <div className="lrow">
              <h2 className="ltitle">Курсы <em>Академии</em></h2>
              <Link to="/courses">Все курсы →</Link>
            </div>
            <div className="cgrid">
              {courses.map((c) => (
                <CourseCard key={c.id} course={c} stats={stats[c.id]} pct={user ? percentDone(stats[c.id], done) : undefined} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="lsec" id="faq">
        <div className="lwrap lwrap--narrow">
          <h2 className="ltitle ltitle--center">Частые <em>вопросы</em></h2>
          {FAQ.map(([q, a]) => (
            <details key={q} className="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 5. CTA */}
      <section className="lcta aurora">
        <h2>Начните с первого урока</h2>
        <p>
          {user
            ? 'Продолжайте обучение или соберите свой курс в Студии.'
            : 'Создайте аккаунт — это займёт минуту. Каталог курсов можно посмотреть и без него.'}
        </p>
        <div className="lcta__actions">
          <Link to={primaryTo} className="btn btn--gold">{primaryLabel}</Link>
          {!user && <Link to="/courses" className="btn btn--outline-light">Смотреть курсы</Link>}
        </div>
      </section>

      <footer className="footer"><div className="container">© {new Date().getFullYear()} {APP_NAME}</div></footer>
    </div>
  );
}
