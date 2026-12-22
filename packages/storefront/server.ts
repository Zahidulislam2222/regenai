import * as serverBuild from 'virtual:react-router/server-build';
import {createRequestHandler} from '@shopify/hydrogen';
import {createHydrogenRouterContext, type HydrogenExecutionContext} from '~/lib/context';
import {protectPrivateResponse, withoutRestrictedHeaders} from '~/lib/response-policy';
import {logSafeError} from '~/lib/safe-logger.server';
import {blockedShopifyProxyResponse, isBlockedShopifyProxyPath} from '~/lib/shopify-proxy-guard';

/**
 * Export a fetch handler in module format.
 */
export default {
  async fetch(
    incoming: Request,
    env: Env,
    executionContext: HydrogenExecutionContext,
  ): Promise<Response> {
    // The Node runtime applies both rules as well; repeating them changes nothing.
    const request = withoutRestrictedHeaders(incoming);
    try {
      const hydrogenContext = await createHydrogenRouterContext(
        request,
        env,
        executionContext,
      );

      // Hydrogen relays these paths to Shopify before routing; refuse them so
      // route-level gates such as the closed cart cannot be bypassed.
      if (isBlockedShopifyProxyPath(new URL(request.url).pathname)) {
        return blockedShopifyProxyResponse();
      }

      /**
       * Create a Hydrogen request handler that internally
       * delegates to React Router for routing and rendering.
       */
      const handleRequest = createRequestHandler({
        build: serverBuild,
        mode: hydrogenContext.settings.mode,
        getLoadContext: () => hydrogenContext,
        // Shopify tracking cookies from subrequests are forwarded only when analytics is on.
        collectTrackingInformation: hydrogenContext.settings.analytics.enabled,
      });

      const response = await handleRequest(request);

      if (hydrogenContext.session.isPending) {
        response.headers.append('Set-Cookie', await hydrogenContext.session.commit());
      }

      // Shopify admin URL redirects are not used by this storefront. The former
      // per-404 redirect lookup made one upstream query per unknown path and
      // logged raw errors, so a 404 now stays a 404.
      return protectPrivateResponse(response, new URL(request.url).pathname);
    } catch {
      logSafeError('requestFailed');
      return new Response('An unexpected error occurred', {status: 500});
    }
  },
};
