/** Whether a key belongs to what has the focus: a field. */
export const isTyping = ({ target }: KeyboardEvent) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.matches("textarea, input:not([type=range], [type=checkbox])"));
