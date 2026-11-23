import logoMark from '../assets/logo-mark.png';

// Знак (золотые ладони-крылья на синем) + название. tone: 'light' — на тёмном фоне, 'dark' — на светлом.
export default function Logo({ tone = 'light', className = '' }) {
  return (
    <span className={`logo ${tone === 'dark' ? 'logo--dark' : ''} ${className}`} role="img" aria-label="Qolqanat">
      <img className="logo__mark" src={logoMark} alt="" width="40" height="40" />
      <span className="logo__text" aria-hidden="true">Qolqanat</span>
    </span>
  );
}
