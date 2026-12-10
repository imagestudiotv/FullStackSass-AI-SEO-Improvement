import * as Sentry from "@sentry/nextjs";

import { dropExpectedErrors } from "./src/lib/sentry-expected";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 1,
  enableLogs: true,
  debug: false,
  // Expected outcomes (a non-admin's 404 on /admin) are not failures: src/lib/sentry-expected.ts.
  beforeSend: dropExpectedErrors,
});
