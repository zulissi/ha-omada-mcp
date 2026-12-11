# Omada MCP for Home Assistant

Home Assistant app wrapping [realtydev/omada-mcp](https://github.com/realtydev/omada-mcp),
an MCP server for TP-Link Omada controllers. The app version mirrors the
upstream release; a daily GitHub Action bumps it once the upstream container
image is published, so Home Assistant's per-app automatic updates do the rest.

Upstream omada-mcp has no HTTP authentication, so this app runs it on
loopback only and exposes it through a bearer-token proxy. Set `mcp_token`
to a long random string and send `Authorization: Bearer <mcp_token>` with
every request (`/healthz` is exempt). Still keep it on your LAN or tailnet
only, never port-forward it, and leave `tool_profile: read-only` unless you
deliberately want write tools exposed.

## Setup

In Omada, go to Settings → Platform Integration → Open API and add an
application in Client mode. Put the controller URL, Client ID, Client Secret,
and Omada ID in the app's Configuration tab. Turn `strict_ssl` off if the
controller uses a self-signed certificate.

Endpoint: `http://<home-assistant>:18300/mcp`, health check at `/healthz`.
