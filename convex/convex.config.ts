import { defineApp } from 'convex/server';
import { v } from 'convex/values';

const app = defineApp({
  env: {
    /**
     * "true" on the dev and preview deployments, so a new person gets the demo
     * people Helga and Paul. Never set on production: there `seedDemo` refuses.
     */
    ALLOW_DEMO: v.optional(v.string()),
  },
});

export default app;
