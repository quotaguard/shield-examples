const https = require('https');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { MainClient, WebsocketClient, DefaultLogger } = require('binance');

const proxyUrl = process.env.QUOTAGUARDSHIELD_URL;
if (!proxyUrl) {
  console.error('Error: set QUOTAGUARDSHIELD_URL to your Shield proxy URL from the QuotaGuard dashboard');
  process.exit(1);
}

// One agent carries both the REST calls and the WebSocket upgrade through the proxy.
const agent = new HttpsProxyAgent(proxyUrl);

// keepAlive: false is required. With the default, the SDK installs its own
// keep-alive https.Agent in place of this one, the requests still succeed,
// and they leave from your server's own IP instead of the proxy.
// proxy: false stops axios from also reading HTTP_PROXY / HTTPS_PROXY.
const client = new MainClient(
  {
    keepAlive: false,
    // api_key: process.env.BINANCE_API_KEY,
    // api_secret: process.env.BINANCE_API_SECRET,
  },
  { httpsAgent: agent, proxy: false },
);

function egressIp() {
  return new Promise((resolve, reject) => {
    https
      .get('https://ip.quotaguard.com', { agent }, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve(JSON.parse(body).ip));
      })
      .on('error', reject);
  });
}

const main = async () => {
  // 1. Egress IP through the same proxy agent.
  console.log('Egress IP seen by ip.quotaguard.com:', await egressIp());

  // 2. Public REST request through the proxy. No API key needed.
  const ticker = await client.getSymbolPriceTicker({ symbol: 'BTCUSDT' });
  console.log('BTCUSDT price via REST:', ticker.price);

  // 3. WebSocket stream through the proxy. wsOptions are passed to ws,
  // so the wss:// upgrade uses the same agent. Exit after the first trade.
  const quietLogger = { ...DefaultLogger, info: () => {} };
  const ws = new WebsocketClient(
    {
      restOptions: { keepAlive: false },
      requestOptions: { httpsAgent: agent, proxy: false },
      wsOptions: { agent },
    },
    quietLogger,
  );

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No WebSocket message within 20s')), 20000);
    ws.on('message', (msg) => {
      if (msg && msg.e === 'trade') {
        console.log('BTCUSDT trade via WebSocket:', msg.p);
        clearTimeout(timer);
        resolve();
      }
    });
    ws.on('exception', (e) => {
      clearTimeout(timer);
      reject(e.event || e);
    });
    // 'main2' is the port 443 spot stream endpoint, which suits egress
    // firewalls that only allow 443. 'main' (port 9443) works the same way.
    ws.subscribe('btcusdt@trade', 'main2');
  });

  ws.closeAll(true);
};

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error:', err && err.message ? err.message : err);
    process.exit(1);
  });
