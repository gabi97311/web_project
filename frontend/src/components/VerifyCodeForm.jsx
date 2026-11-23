import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { CODE_LENGTH, RESEND_COOLDOWN_SEC } from '../config';
import Field from './Field';

// Остаток cooldown хранится в sessionStorage по времени окончания:
// после перезагрузки страницы таймер «Send again» не сбрасывается и не рассинхронизируется с бэкендом.
const cooldownKey = (email) => `qolqanat:code-cooldown:${email.toLowerCase()}`;

function readLeft(email) {
  try {
    const until = Number(sessionStorage.getItem(cooldownKey(email)));
    return Math.max(0, Math.ceil((until - Date.now()) / 1000)) || 0;
  } catch {
    return 0;
  }
}

function writeCooldown(email, seconds) {
  try {
    sessionStorage.setItem(cooldownKey(email), String(Date.now() + seconds * 1000));
  } catch {
    /* sessionStorage недоступен — таймер просто не переживёт перезагрузку */
  }
}

const t = {
  label: 'Код подтверждения',
  intro: (email) => `Введите ${CODE_LENGTH}-значный код, отправленный на ${email}. Он действует 10 минут.`,
  willSend: (email) => `Мы отправим ${CODE_LENGTH}-значный код на ${email}, чтобы убедиться, что адрес ваш.`,
  sendCode: 'Отправить код',
  resend: 'Отправить код ещё раз',
  resendIn: (s) => `Отправить ещё раз через ${s} с`,
  sending: 'Отправка…',
  confirm: 'Подтвердить',
  checking: 'Проверка…',
  sentFirst: (email) => `Мы отправили код на ${email}.`,
  sentNew: (email) => `Новый код отправлен на ${email}.`,
  recent: 'Код уже отправлен недавно. Проверьте почту и папку «Спам».',
  enterCode: `Введите ${CODE_LENGTH}-значный код.`,
  wrong: 'Неверный или истёкший код.',
  attempts: 'Слишком много попыток. Запросите новый код.',
  notFound: 'Аккаунт с этим email не найден.',
  badEmail: 'Введите корректный email.',
};

/**
 * Ввод 6-значного кода из письма (auth-service: POST /auth/verify-code) + отправка (POST /auth/send-code).
 *
 * email       — адрес, на который уходит код;
 * justSent    — код уже отправил сам бэкенд (/auth/register шлёт его сам): повторно не запрашиваем, включаем cooldown;
 * autoSend    — отправить код при открытии (если cooldown не идёт);
 *               без justSent/autoSend пользователь сам нажимает «Отправить код»;
 * onVerified  — вызывается после успешной проверки (и если бэкенд ответил «почта уже подтверждена»);
 * onSkip      — если передан, показывается «Пропустить пока» (подтверждение по выбору);
 * Форма одинаково выглядит на экране входа и в профиле: подписи всегда видны, кнопки — общий набор .btn.
 */
export default function VerifyCodeForm({
  email,
  justSent = false,
  autoSend = false,
  onVerified,
  onSkip,
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [left, setLeft] = useState(() => readLeft(email));
  // Код уже отправлен (в этой сессии)? Пока нет — показываем только кнопку «Отправить код».
  const [sentOnce, setSentOnce] = useState(() => justSent || autoSend || readLeft(email) > 0);
  const started = useRef(false);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(readLeft(email)), 1000);
    return () => clearTimeout(timer);
  }, [left, email]);

  const startCooldown = () => {
    writeCooldown(email, RESEND_COOLDOWN_SEC);
    setLeft(RESEND_COOLDOWN_SEC);
  };

  const send = async () => {
    setSending(true);
    setError('');
    setInfo('');
    try {
      await api.requestCode({ email });
      setInfo(sentOnce ? t.sentNew(email) : t.sentFirst(email));
      setSentOnce(true);
      startCooldown();
    } catch (err) {
      if (err.status === 429) {
        // Код уже отправлен недавно — это не ошибка.
        setInfo(t.recent);
        setSentOnce(true);
        startCooldown();
      } else if (err.status === 400 && /verified/i.test(err.detail)) {
        await onVerified?.();
      } else if (err.status === 404) {
        setError(t.notFound);
      } else if (err.status === 422) {
        setError(t.badEmail);
      } else {
        setError(err.message);
      }
    } finally {
      setSending(false);
    }
  };

  // ref-защита: в StrictMode эффект выполняется дважды, а письмо должно уйти один раз.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (justSent) {
      startCooldown();
      setInfo(t.sentFirst(email));
    } else if (autoSend && readLeft(email) === 0) {
      send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (code.length !== CODE_LENGTH) {
      setError(t.enterCode);
      return;
    }

    setBusy(true);
    setError('');
    setInfo('');
    try {
      await api.verifyCode({ email, code });
    } catch (err) {
      if (err.status === 400) {
        setError(/лимит/i.test(err.detail) ? t.attempts : t.wrong);
        setCode('');
      } else if (err.status === 404) {
        setError(t.notFound);
      } else if (err.status === 422) {
        setError(t.enterCode);
      } else {
        setError(err.message);
      }
      setBusy(false);
      return;
    }
    try {
      await onVerified?.();
    } finally {
      setBusy(false);
    }
  };

  const skipBlock = onSkip && (
    <button type="button" className="btn btn--ghost btn--block" onClick={onSkip} disabled={busy || sending}>
      Пропустить пока
    </button>
  );

  const messages = (
    <>
      {info && <p className="alert alert--ok" role="status">{info}</p>}
      {error && <p className="alert" role="alert">{error}</p>}
    </>
  );

  // Код ещё не отправлен — пользователь сам решает, когда подтверждать.
  if (!sentOnce) {
    return (
      <div>
        {messages}
        <p className="auth__text">{t.willSend(email)}</p>
        <div className="auth__actions">
          <button type="button" className="btn btn--solid btn--block" onClick={send} disabled={sending}>
            {sending ? t.sending : t.sendCode}
          </button>
          {skipBlock}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {messages}

      <p className="auth__text">{t.intro(email)}</p>

      <Field
        label={t.label}
        name="code"
        className="codeinput"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={CODE_LENGTH}
        autoFocus
        value={code}
        onChange={(e) => {
          setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
          setError('');
        }}
      />

      <div className="auth__actions">
        <button className="btn btn--solid btn--block" type="submit" disabled={busy}>
          {busy ? t.checking : t.confirm}
        </button>
        <button type="button" className="btn btn--ghost btn--block" disabled={left > 0 || sending} onClick={send}>
          {sending ? t.sending : left > 0 ? t.resendIn(left) : t.resend}
        </button>
        {skipBlock}
      </div>
    </form>
  );
}
