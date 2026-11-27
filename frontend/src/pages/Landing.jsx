import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { APP_NAME, HOME_AUTH } from '../config';
import { useFetch } from '../hooks/useFetch';
import { percentDone, useCourseStats } from '../hooks/useCourseStats';
import { useReveal } from '../hooks/useReveal';
import { useI18n } from '../i18n';
import { openAssistant } from '../components/chat/assistantBus';
import A11yMenu from '../components/A11yMenu';
import CourseCard from '../components/CourseCard';
import Icon from '../components/Icon';
import LangSwitch from '../components/LangSwitch';
import Logo from '../components/Logo';
import { CourseGridSkeleton, EmptyState } from '../components/Skeleton';
import { getProgress } from '../progress';

/** Плавающее окно-превью в Hero (4 шага пайплайна Qolqanat). */
function HeroPreview({ t }) {
  const words = t('landing.flowWords');
  return (
    <div className="hpreview" aria-hidden="true">
      <div className="hpreview__bar">
        <span className="hpreview__dots"><i /><i /><i /></span>
        <span className="hpreview__title">Qolqanat · {t('landing.flowHead')}</span>
        <span className="hpreview__pill">{t('landing.flowDemoBadge')}</span>
      </div>
      <div className="hpreview__body">
        <div className="hpreview__row">
          <span className="hpreview__label">{t('landing.flow1')}</span>
          <span className="flow__fingers"><i /><i /><i /><i /><i /></span>
        </div>
        <div className="hpreview__row">
          <span className="hpreview__label">{t('landing.flow2')}</span>
          <span className="flow__words">
            {(Array.isArray(words) ? words : []).map((w) => <b key={w}>{w}</b>)}
          </span>
        </div>
        <div className="hpreview__out">
          <span className="hpreview__label">{t('landing.flow3')}</span>
          <p>{t('landing.flowOut')}</p>
        </div>
        <div className="hpreview__row">
          <span className="hpreview__label">{t('landing.flow4')}</span>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { hash } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: courses, loading: coursesLoading } = useFetch(
    () => academy.courses.list({ is_published: true, limit: 3 }),
    []
  );
  const stats = useCourseStats(courses);
  const done = new Set(Object.keys(user ? getProgress(user.id ?? user.username) : {}));
  const revealRef = useReveal([coursesLoading]);

  const primaryTo = user ? HOME_AUTH : '/register';
  const primaryLabel = user ? t('landing.ctaContinue') : t('landing.ctaStart');

  const navItems = [
    ['#ecosystem', t('landing.navEcosystem')],
    ['#problem', t('landing.navProblem')],
    ['#scenarios', t('landing.navScenarios')],
    ['#academy', t('landing.navAcademy')],
    ['#faq', t('landing.navFaq')],
  ];

  const problems = t('landing.problems') || [];
  const scenarios = t('landing.scenarios') || [];
  const specs = t('landing.specs') || [];
  const faq = t('landing.faq') || [];

  // 6 плиток экосистемы: сначала 4 работающих модуля, затем 2 в разработке (LND-ECO-003..008).
  const ecoModules = [
    { icon: 'book', title: t('landing.ecoTile1'), status: 'live', to: '/courses' },
    { icon: 'sparkles', title: t('landing.ecoTile2'), status: 'live', onClick: openAssistant },
    { icon: 'chat', title: t('landing.ecoTile3'), status: 'live', onClick: openAssistant },
    { icon: 'studio', title: t('landing.ecoTile4'), status: 'live', to: '/courses' },
    { icon: 'glove', title: t('landing.ecoTile5'), status: 'dev' },
    { icon: 'mic', title: t('landing.ecoTile6'), status: 'dev' },
  ];

  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView();
  }, [hash]);

  return (
    <main id="main-content" ref={revealRef}>
      {/* 1. Mesh-Hero */}
      <section className="hero mesh-hero">
        {!user && (
          <header className="lhead">
            <Link to="/" aria-label={APP_NAME}><Logo /></Link>
            <nav className="lhead__nav" aria-label="Sections">
              {navItems.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
            </nav>
            <div className="lhead__actions">
              <LangSwitch />
              <A11yMenu />
              <Link to="/login" className="btn btn--outline-light btn--sm lhead__auth">{t('nav.login')}</Link>
              <Link to="/register" className="btn btn--gold btn--sm lhead__auth">{t('nav.register')}</Link>
              <button
                type="button"
                className="header__burger"
                aria-expanded={menuOpen}
                aria-controls="landing-mobile-nav"
                aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
              </button>
            </div>
          </header>
        )}

        {!user && menuOpen && (
          <nav id="landing-mobile-nav" className="mobile-drawer mobile-drawer--hero" aria-label="Mobile navigation">
            {navItems.map(([href, label]) => (
              <a key={href} href={href} className="mobile-drawer__link" onClick={() => setMenuOpen(false)}>
                {label}
              </a>
            ))}
            <div className="mobile-drawer__actions">
              <Link to="/login" className="btn btn--outline-light btn--sm btn--block" onClick={() => setMenuOpen(false)}>{t('nav.login')}</Link>
              <Link to="/register" className="btn btn--gold btn--sm btn--block" onClick={() => setMenuOpen(false)}>{t('nav.register')}</Link>
            </div>
          </nav>
        )}

        <div className="hero__grid">
          <div className="hero__text" data-reveal>
            <p className="hero__eyebrow">{t('landing.eyebrow')}</p>
            <h1>{t('landing.heroTitle')}</h1>
            <p className="hero__lead">{t('landing.heroLead')}</p>
            <div className="hero__cta">
              <Link to={primaryTo} className="btn btn--gold">{primaryLabel}</Link>
              <Link to="/courses" className="btn btn--outline-light">{t('landing.ctaCatalog')}</Link>
            </div>
            <ul className="hero__stats" aria-label="Platform highlights">
              <li><strong>{t('landing.metric1Val')}</strong><span>{t('landing.metric1Label')}</span></li>
              <li><strong>{t('landing.metric2Val')}</strong><span>{t('landing.metric2Label')}</span></li>
              <li><strong>{t('landing.metric3Val')}</strong><span>{t('landing.metric3Label')}</span></li>
            </ul>
          </div>
          <div data-reveal style={{ '--d': '120ms' }}>
            <HeroPreview t={t} />
          </div>
        </div>
      </section>

      {/* 2. Модули экосистемы (6 плиток: 4 работают сейчас + 2 в разработке) */}
      <section className="lsec" id="ecosystem">
        <div className="lwrap">
          <div className="lhead-block" data-reveal>
            <p className="lsec__kicker">{t('landing.ecoKicker')}</p>
            <h2 className="ltitle">
              {t('landing.ecoTitle1')}<em>{t('landing.ecoTitleEm')}</em>{t('landing.ecoTitle2')}
            </h2>
          </div>

          <div className="eco-frame" data-reveal>
            <div className="eco-grid">
              {ecoModules.map((m, i) => {
                const content = (
                  <>
                    <span className={`eco-tile__icon ${m.status === 'dev' ? 'is-dev' : ''}`} aria-hidden="true">
                      <Icon name={m.icon} size={24} />
                    </span>
                    <div className="eco-tile__body">
                      <strong>{m.title}</strong>
                      <span className={`dev-pill ${m.status === 'dev' ? 'dev-pill--soon' : 'dev-pill--live'}`}>
                        {m.status === 'dev' ? t('common.inDev') : t('common.available')}
                      </span>
                    </div>
                  </>
                );
                if (m.onClick) {
                  return (
                    <button key={m.title} type="button" className="eco-tile eco-tile--btn" onClick={m.onClick} style={{ '--d': `${i * 55}ms` }}>
                      {content}
                    </button>
                  );
                }
                if (m.to?.startsWith('/')) {
                  return (
                    <Link key={m.title} to={m.to} className="eco-tile" style={{ '--d': `${i * 55}ms` }}>
                      {content}
                    </Link>
                  );
                }
                if (m.to?.startsWith('#')) {
                  return (
                    <a key={m.title} href={m.to} className="eco-tile" style={{ '--d': `${i * 55}ms` }}>
                      {content}
                    </a>
                  );
                }
                return (
                  <div key={m.title} className="eco-tile" style={{ '--d': `${i * 55}ms` }}>
                    {content}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Проблема (сетка 2×2 с синими номерными кружками 1–4) */}
      <section className="lsec lsec--soft" id="problem">
        <div className="lwrap">
          <div className="lhead-block" data-reveal>
            <p className="lsec__kicker">{t('landing.problemKicker')}</p>
            <h2 className="ltitle">{t('landing.problemTitle1')}<em>{t('landing.problemTitleEm')}</em></h2>
          </div>
          <ol className="numcards">
            {problems.map((p, i) => (
              <li key={p.n} className="numcard" data-reveal style={{ '--d': `${i * 70}ms` }}>
                <span className="numcard__badge" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Сценарии (сине-циановая полоса, 4 шага) */}
      <section className="band-cyan" id="scenarios">
        <div className="lwrap">
          <div className="lhead-block lhead-block--light" data-reveal>
            <p className="lsec__kicker lsec__kicker--light">{t('landing.scenariosKicker')}</p>
            <h2 className="ltitle ltitle--light">
              {t('landing.scenariosTitle1')}{t('landing.scenariosTitleEm')}{t('landing.scenariosTitle2')}
            </h2>
          </div>

          <ol className="band-steps">
            {scenarios.map((s, i) => (
              <li key={s.title} className="band-step" data-reveal style={{ '--d': `${i * 80}ms` }}>
                <span className="band-step__circle" aria-hidden="true">{i + 1}</span>
                <span className="band-step__role">{s.role}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>

          <div className="band-cyan__cta" data-reveal>
            <Link to={primaryTo} className="btn btn--outline-light">{primaryLabel}</Link>
          </div>
        </div>
      </section>

      {/* 5. Превью: Карточка 1 (Работает сейчас: Академия) → Карточка 2 (В разработке: Перчатка) + реальные курсы */}
      <section className="lsec" id="academy">
        <div className="lwrap">
          <div className="lrow" data-reveal>
            <div>
              <p className="lsec__kicker">{t('landing.coursesKicker')}</p>
              <h2 className="ltitle">{t('landing.coursesTitle1')}<em>{t('landing.coursesTitleEm')}</em></h2>
            </div>
            <Link to="/courses" className="btn btn--ghost btn--sm">
              {t('landing.allCourses')} <Icon name="arrowRight" size={18} />
            </Link>
          </div>

          <div className="split-preview" data-reveal>
            <article className="bluecard">
              <div className="bluecard__head">
                <Icon name="book" size={18} />
                <span>{t('landing.academyTitle')}</span>
                <span className="bluecard__tag bluecard__tag--ok">{t('common.available')}</span>
              </div>
              <div className="bluecard__body">
                <p>{t('landing.academyText')}</p>
                <div className="bento__links">
                  <Link to="/courses" className="btn btn--solid btn--sm">{t('landing.openAcademy')}</Link>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={openAssistant}>
                    {t('landing.askAi')}
                  </button>
                </div>
              </div>
            </article>

            <article className="bluecard">
              <div className="bluecard__head">
                <Icon name="glove" size={18} />
                <span>{t('landing.gloveTitle')}</span>
                <span className="bluecard__tag">{t('common.inDev')}</span>
              </div>
              <div className="bluecard__body">
                <p>{t('landing.gloveText')}</p>
                <button type="button" className="btn btn--ghost btn--sm" onClick={openAssistant}>
                  {t('landing.gloveCta')} <Icon name="arrowRight" size={16} />
                </button>
              </div>
            </article>
          </div>

          <div style={{ marginTop: 32 }} data-reveal>
            {coursesLoading ? (
              <CourseGridSkeleton count={3} />
            ) : courses?.length > 0 ? (
              <div className="cgrid">
                {courses.map((c) => (
                  <CourseCard
                    key={c.id}
                    course={c}
                    stats={stats[c.id]}
                    pct={user ? percentDone(stats[c.id], done) : undefined}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon="book"
                title={t('landing.emptyCoursesTitle')}
                description={t('landing.emptyCoursesDesc')}
                action={<Link to="/courses" className="btn btn--solid btn--sm">{t('landing.goCatalog')}</Link>}
              />
            )}
          </div>
        </div>
      </section>

      {/* 6. Возможности платформы (без технического жаргона) */}
      <section className="lsec lsec--soft" id="specs">
        <div className="lwrap">
          <div className="lhead-block" data-reveal>
            <p className="lsec__kicker">{t('landing.specsKicker')}</p>
            <h2 className="ltitle">{t('landing.specsTitle1')}<em>{t('landing.specsTitleEm')}</em></h2>
          </div>
          <ul className="specs">
            {specs.map((sp, i) => (
              <li key={sp.title} className="specs__card" data-reveal style={{ '--d': `${i * 65}ms` }}>
                <span className="specs__icon" aria-hidden="true"><Icon name={sp.icon} size={22} /></span>
                <p className="specs__val">{sp.value}</p>
                <h3>{sp.title}</h3>
                <p className="specs__text">{sp.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 7. FAQ */}
      <section className="lsec" id="faq">
        <div className="lwrap lwrap--narrow" data-reveal>
          <div className="lhead-block">
            <p className="lsec__kicker">{t('landing.faqKicker')}</p>
            <h2 className="ltitle">{t('landing.faqTitle1')}<em>{t('landing.faqTitleEm')}</em></h2>
          </div>
          {faq.map(([q, a]) => (
            <details key={q} className="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 8. Финальный CTA */}
      <section className="lcta mesh-cta">
        <div className="lwrap lwrap--narrow" data-reveal>
          <h2>{t('landing.finalTitle')}</h2>
          <p>{user ? t('landing.finalUser') : t('landing.finalGuest')}</p>
          <div className="lcta__actions">
            <Link to={primaryTo} className="btn btn--gold">{primaryLabel}</Link>
            {!user && <Link to="/courses" className="btn btn--outline-light">{t('landing.watchCourses')}</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}
