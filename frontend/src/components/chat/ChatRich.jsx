/* Мини-рендер ответа ассистента: **жирный**, `код`, маркированные и нумерованные списки.
   Без dangerouslySetInnerHTML — текст от модели никогда не попадает в разметку как HTML. */

function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    return part;
  });
}

export default function ChatRich({ text }) {
  const blocks = [];
  let items = [];
  let ordered = false;

  const flush = () => {
    if (!items.length) return;
    const Tag = ordered ? 'ol' : 'ul';
    blocks.push(<Tag key={`l${blocks.length}`}>{items}</Tag>);
    items = [];
  };

  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    const m = line.match(/^([-*•]|\d+[.)])\s+(.*)/);
    if (m) {
      const isOrdered = /\d/.test(m[1]);
      if (items.length && isOrdered !== ordered) flush();
      ordered = isOrdered;
      items.push(<li key={i}>{inline(m[2])}</li>);
    } else {
      flush();
      if (line) blocks.push(<p key={i}>{inline(line)}</p>);
    }
  });
  flush();

  return <>{blocks}</>;
}
