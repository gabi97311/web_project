/** Шина «открыть ассистента»: шапка и таб-бар не знают про внутренности виджета. */
export const OPEN_ASSISTANT_EVENT = 'qolqanat:open-assistant';

export function openAssistant() {
  window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT));
}
