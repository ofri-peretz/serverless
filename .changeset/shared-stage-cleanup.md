---
'@interlace/serverless-api-gateway-caching': patch
---

With `sharedApiGateway: true`, `sls remove` and `sls caching disable` no longer turn off caching on the shared stage. Before, removing one service disabled the cache for every service on that gateway.
