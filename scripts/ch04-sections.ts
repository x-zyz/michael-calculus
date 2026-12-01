export function sectionOf({ id }: { id: string }): string {
  const textbook = /^jc935-4-([1-5]|review)-/.exec(id);
  if (textbook) return textbook[1];
  if (/^p\d+$/.test(id)) return "core";
  throw new Error(`Unclassified Chapter 4 ID: ${id}`);
}
