import os, base64
import urllib3
from urllib.parse import urlparse, unquote

# QUOTAGUARDSHIELD_URL is https://user:pass@<region>-shield-01.quotaguard.com:9294.
# The hop from this function to the proxy is TLS; the request to the target
# is tunneled through it unchanged. urllib3 does not send credentials embedded
# in the proxy URL, so split them out and pass explicit Proxy-Authorization headers.
qg = urlparse(os.environ["QUOTAGUARDSHIELD_URL"])
proxy = urllib3.ProxyManager(
    f"{qg.scheme}://{qg.hostname}:{qg.port}",
    proxy_headers=urllib3.make_headers(
        proxy_basic_auth=f"{unquote(qg.username)}:{unquote(qg.password)}"
    ),
)


def lambda_handler(event, context):
    headers = event.get("headers") or {}

    # Reject calls that don't carry your secret key
    if headers.get("x-relay-key") != os.environ["RELAY_KEY"]:
        return {"statusCode": 403, "body": "Forbidden"}

    target = headers.get("x-target-url")
    if not target:
        return {"statusCode": 400, "body": "Missing X-Target-URL header"}

    method = event.get("requestContext", {}).get("http", {}).get("method", "GET")
    body = event.get("body")
    if body and event.get("isBase64Encoded"):
        body = base64.b64decode(body)

    # Pass through the headers the target API needs
    fwd = {}
    for name in ("content-type", "authorization", "accept"):
        if name in headers:
            fwd[name] = headers[name]
    # Any header you prefix with "x-fwd-" is forwarded without the prefix
    # (e.g. X-Fwd-X-Api-Key: abc arrives at the target as X-Api-Key: abc).
    for name, value in headers.items():
        if name.startswith("x-fwd-"):
            fwd[name[6:]] = value

    # Login flows that answer with a redirect carry their code in the Location
    # header. X-Relay-Follow-Redirects: false returns that answer untouched.
    follow = headers.get("x-relay-follow-redirects", "").lower() != "false"

    resp = proxy.request(
        method, target, body=body, headers=fwd, timeout=30.0, redirect=follow
    )
    out = {"Content-Type": resp.headers.get("Content-Type", "application/json")}
    if "Location" in resp.headers:
        out["Location"] = resp.headers["Location"]
    return {
        "statusCode": resp.status,
        "headers": out,
        "body": resp.data.decode("utf-8", errors="replace"),
    }
