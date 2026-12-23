/** Whether a key belongs to what has the focus: a field, a list. */
export const isTyping = ({ target }: KeyboardEvent) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.matches(
      "textarea, select, input:not([type=range], [type=checkbox])",
    ));
