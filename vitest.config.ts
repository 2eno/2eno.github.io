/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// getViteConfig lets tests import and render .astro components.
export default getViteConfig({
  test: {
    include: ['tests/**/*.test.{ts,mjs}'],
  },
});
