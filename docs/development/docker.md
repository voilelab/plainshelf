# Docker

PlainShelf ships an Ubuntu 24.04-based container image that bundles the server
and the embedded frontend. Tagged releases publish it as
`ghcr.io/voilelab/plainshelf`; see [Installation](../installation.md#option-3-docker)
for the available tags. To build it from source, see
[Local development setup](setup.md#docker-image).

## Run the container

Start the server with its data in a Docker volume, then open
<http://127.0.0.1:20000>:

```bash
docker run --rm \
  --name plainshelf \
  -p 127.0.0.1:20000:20000 \
  -v plainshelf-data:/data \
  ghcr.io/voilelab/plainshelf:latest
```

The volume keeps the shelf and the application store when the container is
replaced. Without one, they are deleted with the container.

!!! warning "Keep the port on `127.0.0.1`"
    PlainShelf has no login: any device that can reach the port can read and change
    your library. The container's `local_token` mode only stops other websites from
    using your browser to do so. To open it to your home network or a VPN, follow
    [Tier B](../deployment-and-threat-model.md#tier-b-home-lan-nas-including-vpn-remote).
    Never put it on the public internet.

!!! warning "`mode: none` on a non-loopback address"
    With `app_conf.security.mode: "none"`, the API answers every request, writes and
    deletes included, without the token or origin check. The Web UI shows a
    persistent, collapsible warning when the server is also bound to a non-loopback
    address. Use `mode: "none"` only when something in front of the container, such
    as a reverse proxy that asks for a login, already decides who gets in.

!!! tip "Stop timeout on a network shelf"
    `docker stop` and Compose wait 10 seconds before killing the container. A
    killed server loses its unsaved shelf caches and rescans on the next start,
    which is slow over SMB. With a network shelf, allow more time:
    `docker stop -t 30 plainshelf`, or `stop_grace_period: 30s` in Compose. See
    [`server_conf`](../reference/configuration.md#server_conf) for what shutdown
    does.

## Default container config

The image uses `docker/config.yaml`, which:

- Listens on `0.0.0.0:20000` inside the container. The server cannot see that
  the host publishes the port on `127.0.0.1` only, so the Web UI shows its
  network notice and the log prints its network warning anyway; dismiss the
  notice once you have checked the published address
- Stores data in `/data/shelf` and `/data/store`
- Sets `app_conf.security.mode: "local_token"`. A browser opened against the
  container needs no setup.

By default you can make changes only at `http://127.0.0.1:20000` and
`http://localhost:20000`, and any other host name is refused altogether. To use
another address, such as another host port
(`-p 127.0.0.1:8080:20000`), a NAS's LAN IP or a domain, add that exact origin to
[`allowed_origins`](../reference/configuration.md#app_confsecurity) in your own
config.

## Custom configuration

Mount your own config file over `/etc/plainshelf/config.yaml`:

```bash
docker run --rm \
  --name plainshelf \
  -p 127.0.0.1:20000:20000 \
  -v plainshelf-data:/data \
  -v "$PWD/path/to/config.yaml:/etc/plainshelf/config.yaml:ro" \
  ghcr.io/voilelab/plainshelf:latest
```

## Health check

The image exposes a `/health` endpoint. Docker uses it automatically once the
container starts; to check it by hand:

```bash
curl http://127.0.0.1:20000/health
```
