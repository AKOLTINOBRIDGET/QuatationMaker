/** Looks up a required application element by its stable HTML id. */
export function byId(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing application element: #${id}`);
  return element;
}
