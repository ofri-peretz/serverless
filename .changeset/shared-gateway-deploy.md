---
'@interlace/serverless-api-gateway-caching': patch
---

A service on a shared gateway now gets its cache settings on deploy. Before, setting `restApiId` without a REST API in the service's own template logged `No REST API found` and cached nothing.

Before you upgrade, check that every service that does not own its gateway sets `sharedApiGateway: true`. Without it, a deploy now changes the cache settings of the whole stage, which other services use too.
