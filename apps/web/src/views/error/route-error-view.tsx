import { tryRecoverFromChunkError } from '@/utils/chunk-recovery';
import * as Sentry from '@sentry/react';
import { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

import { View404 } from './404-view';
import { View500 } from './500-view';

/**
 * Shown by the router when a page throws while rendering or loading, in place
 * of react-router's developer error screen.
 */
export function RouteErrorView() {
  const error = useRouteError();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  useEffect(() => {
    if (isNotFound) return;
    // A stale chunk after a deploy is fixed by reloading; no need to report it.
    if (tryRecoverFromChunkError(error)) return;
    Sentry.captureException(error);
  }, [error, isNotFound]);

  return isNotFound ? <View404 /> : <View500 />;
}
