/**
 * What a text field holds when the form is sent. Password managers do not always announce what they fill in,
 * so state that follows the events of a field can miss it.
 */
export const textIn = (form: HTMLFormElement, name: string): string => {
  const value = new FormData(form).get(name);
  return typeof value === 'string' ? value : '';
};
