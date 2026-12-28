const https = require('https');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { RestClient, WebsocketClient, DefaultLogger } = require('okx-api');

const proxyUrl = process.env.QUOTAGUARDSHIELD_URL;
if (!proxyUrl) {
  console.error('Error: set QUOTAGUARDSHIELD_URL to your Shield proxy URL from the QuotaGuard dashboard');
  process.exit(1);
}

// One agent carries both the REST calls and the WebSocket upgrade through the proxy.
const agent = new HttpsProxyAgent(proxyUrl);

// keepAlive: false is required. With keepAlive on, the SDK installs its own
// keep-alive https.Agent in place of this one, the requests still succeed,
// and they leave from your server's own IP instead of the proxy.
// proxy: false stops axios from also reading HTTP_PROXY / HTTPS_PROXY.
const client = new RestClient(
  {
    keepAlive: false,
    // apiKey: process.env.OKX_API_KEY,
    // apiSecret: process.env.OKX_API_SECRET,
    // apiPass: process.env.OKX_API_PASSPHRASE,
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
  const [ticker] = await client.getTicker({ instId: 'BTC-USDT' });
  console.log('BTC-USDT last via REST:', ticker.last);

  // 3. WebSocket stream through the proxy. wsOptions are passed to ws,
  // so the wss:// upgrade uses the same agent. Exit after the first ticker.
  const quietLogger = { ...DefaultLogger, info: () => {} };
  const ws = new WebsocketClient(
    {
      requestOptions: { keepAlive: false },
      wsOptions: { agent },
    },
    quietLogger,
  );

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No WebSocket message within 20s')), 20000);
    ws.on('update', (msg) => {
      if (msg && msg.arg && msg.arg.channel === 'tickers' && msg.data && msg.data[0]) {
        console.log('BTC-USDT last via WebSocket:', msg.data[0].last);
        clearTimeout(timer);
        resolve();
      }
    });
    ws.on('exception', (e) => {
      clearTimeout(timer);
      reject(e.event || e);
    });
    ws.subscribe({ channel: 'tickers', instId: 'BTC-USDT' });
  });

  ws.closeAll(true);
};

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error:', err && err.message ? err.message : err);
    process.exit(1);
  });
