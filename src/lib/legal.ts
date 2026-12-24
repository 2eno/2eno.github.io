/** True if the whole value is an unfilled [placeholder] (see src/site.config.ts). */
export const isPlaceholder = (value: string): boolean => /^\[.*\]$/.test(value.trim());
