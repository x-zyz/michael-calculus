export function sectionOf({ id }: { id: string }): string {
  const textbook = /^jc935-5-([1-5]|review)-/.exec(id);
  if (textbook) return textbook[1];
  // The app groups these textbook Chapter 6 applications under Chapter 5.
  const application = /^jc935-6-(2|3|review)-/.exec(id);
  if (application) return `6-${application[1]}`;
  if (/^p\d+$/.test(id)) return "core";
  throw new Error(`Unclassified Chapter 5 ID: ${id}`);
}
