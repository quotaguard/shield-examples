NodeJS OKX SDK (axios and ws) through QuotaGuard Shield Example
--

This example shows how to route the [okx-api](https://www.npmjs.com/package/okx-api) Node.js SDK through a QuotaGuard Shield proxy. It makes a public REST request, subscribes to the BTC-USDT `tickers` WebSocket channel, and prints the egress IP so you can confirm the static IP is in use. No API key is needed to run it.

# Prerequisites
```
npm install okx-api https-proxy-agent
```

# Run example
```
QUOTAGUARDSHIELD_URL=... node index.js
```

Be sure to set QUOTAGUARDSHIELD_URL to your HTTPS proxy URL from the [QuotaGuard Dashboard](https://www.quotaguard.com/setup/outbound).

Example output:
```
Egress IP seen by ip.quotaguard.com: <one of your two QuotaGuard IPs>
BTC-USDT last via REST: 45627.9
BTC-USDT last via WebSocket: 45634.1
```

# How it works

- `RestClient` takes axios network options as its second argument. Passing `httpsAgent: new HttpsProxyAgent(QUOTAGUARDSHIELD_URL)` sends every REST call, public and signed alike, through the proxy.
- `keepAlive: false` in the first argument is required whenever keep-alive is switched on in your app. With `keepAlive: true`, the SDK installs its own keep-alive agent in place of the proxy agent. Requests still succeed, but they leave from your server's own IP, so the static IP is never used. Check the egress IP or your dashboard rather than trusting a 200 response.
- `proxy: false` stops axios from also reading `HTTP_PROXY` / `HTTPS_PROXY` environment variables.
- `WebsocketClient` passes `wsOptions` straight to the `ws` library, so `wsOptions: { agent }` tunnels the `wss://` upgrade through the proxy too.

# Signed requests and API keys

Add `apiKey`, `apiSecret` and `apiPass` to the first `RestClient` argument and the SDK signs for you. Those calls use the same proxied axios instance, so nothing else changes. On the OKX side, bind the key to your two QuotaGuard static IPs (OKX deletes trade-enabled keys with no IP binding after 14 days of inactivity) and grant only the permissions the app needs (Read, plus Trade if it places orders). Leave Withdraw off unless the app really moves funds.

More: [OKX JavaScript SDK](https://siebly.io/sdk/okx/javascript) and its [proxy guide](https://sieblyio.github.io/docs/okx/guides/proxies.html).

# Test in Docker
```
docker build -t qg-shield-node-okx-sdk-example .
docker run -e QUOTAGUARDSHIELD_URL=... qg-shield-node-okx-sdk-example
```
