NodeJS Binance SDK (axios and ws) through QuotaGuard Shield Example
--

This example shows how to route the [binance](https://www.npmjs.com/package/binance) Node.js SDK through a QuotaGuard Shield proxy. It makes a public REST request, subscribes to the `btcusdt@trade` WebSocket stream, and prints the egress IP so you can confirm the static IP is in use. No API key is needed to run it.

# Prerequisites
```
npm install binance https-proxy-agent
```

# Run example
```
QUOTAGUARDSHIELD_URL=... node index.js
```

Be sure to set QUOTAGUARDSHIELD_URL to your HTTPS proxy URL from the [QuotaGuard Dashboard](https://www.quotaguard.com/setup/outbound).

Binance.com refuses US IP addresses. On a US proxy this example stops with "Service unavailable from a restricted location", so run it through a proxy in a region Binance serves. It was tested through eu-west. To move an existing subscription to another region, write to [Support](mailto:support@quotaguard.com).

Example output:
```
Egress IP seen by ip.quotaguard.com: <one of your two QuotaGuard IPs>
BTCUSDT price via REST: 45629.12000000
BTCUSDT trade via WebSocket: 45633.13000000
```

# How it works

- `MainClient` takes axios network options as its second argument. Passing `httpsAgent: new HttpsProxyAgent(QUOTAGUARDSHIELD_URL)` sends every REST call, public and signed alike, through the proxy. `USDMClient`, `CoinMClient` and `PortfolioClient` take the same two arguments.
- `keepAlive: false` in the first argument is required. With the default, the SDK installs its own keep-alive agent in place of the proxy agent. Requests still succeed, but they leave from your server's own IP, so the static IP is never used. Check the egress IP or your dashboard rather than trusting a 200 response.
- `proxy: false` stops axios from also reading `HTTP_PROXY` / `HTTPS_PROXY` environment variables.
- `WebsocketClient` passes `wsOptions` straight to the `ws` library, so `wsOptions: { agent }` tunnels the `wss://` upgrade through the proxy too. `restOptions` and `requestOptions` cover the REST calls the WebSocket client makes for user data streams.
- The example subscribes on the `main2` connection, the port 443 spot stream endpoint, which suits egress firewalls that only allow port 443.

# Signed requests and API keys

Add `api_key` and `api_secret` to the first `MainClient` argument and the SDK signs for you. Those calls use the same proxied axios instance, so nothing else changes. On the Binance side, restrict the key to your two QuotaGuard static IPs and grant only the permissions the app needs (usually Reading, plus Spot trading if it places orders). Leave withdrawals off unless the app really moves funds.

More: [Binance JavaScript SDK](https://siebly.io/sdk/binance/javascript) and its [proxy guide](https://sieblyio.github.io/docs/binance/guides/proxies.html).

# Test in Docker
```
docker build -t qg-shield-node-binance-sdk-example .
docker run -e QUOTAGUARDSHIELD_URL=... qg-shield-node-binance-sdk-example
```
