# NSArmoire Butler

NSArmoire Butler reads the local FFXIV game process, shows a small pixel-style Windows guide window, and exposes a loopback-only JSON API for the NSArmoire web page.

The helper only listens on `127.0.0.1`. It does not upload wardrobe snapshots to a server.

Current MVP scope:

- Reads `ffxiv_dx11.exe`.
- Shows current process, character, core storage progress, retainer cache progress, and the next in-game window the user should open.
- Reads current character name and home world for snapshot identity.
- Locates glamour dresser, inventory, armoury, saddlebag, current retainer cache, retainer identities, and cabinet data using external process memory probes.
- Exposes `nsarmoire.snapshot.v1`.
- Emits `/probe.snapshotContentHash` so the web page can refresh only when readable wardrobe content changes.
- Emits per-instance `hq`, dye, quantity, and `spiritbond` fields for inventory-like containers when they are readable.
- Emits `character.name` and `character.world` when the character is loaded. Stable character ID is reserved for a later step.

## Run

```powershell
dotnet run --project .\NSArmoireButler.csproj
```

The executable opens a Windows GUI window. Closing the window stops the local API server.

Optional arguments:

```powershell
dotnet run --project .\NSArmoireButler.csproj -- --port 8015
dotnet run --project .\NSArmoireButler.csproj -- --pid 12345
dotnet run --project .\NSArmoireButler.csproj -- --allow-origin https://example.com
dotnet run --project .\NSArmoireButler.csproj -- --web-url "http://localhost:5173/#/ffxiv/armoire?connect=1"
dotnet run --project .\NSArmoireButler.csproj -- --no-open-web
```

Default endpoint:

```text
http://127.0.0.1:8015
```

Health check:

```text
http://127.0.0.1:8015/health
```

By default, starting the executable opens the NSArmoire web page with `connect=1`; the page then connects back to `127.0.0.1:8015`.

## Windows protocol

Release packages include `register-protocol.ps1`. Run it from the extracted release folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\register-protocol.ps1
```

This registers:

```text
nsarmoire-butler://start
```

After registration, the web page can ask Windows to launch NSArmoire Butler when the local API is not already running. Browsers still show their normal confirmation dialog before opening a local app.

To remove the protocol registration:

```powershell
powershell -ExecutionPolicy Bypass -File .\unregister-protocol.ps1
```

## API

| Method | Path | Purpose |
| ------ | ---- | ------- |
| `GET` | `/health` | Helper status, catalog status, and supported containers. |
| `GET` | `/processes` | List selectable `ffxiv_dx11` processes. |
| `POST` | `/process/select` | Select a target process with `{ "pid": number }`. |
| `GET` | `/probe` | Probe readable character, container, cabinet, and retainer state. |
| `GET` | `/catalog` | Return the local `nsarmoire.catalog.v1` JSON used for cabinet item mapping. |
| `GET` | `/snapshot` | Read current available containers as `nsarmoire.snapshot.v1`. |
| `POST` | `/snapshot/refresh` | Read current available containers again. |
| `GET` | `/open-v2` | Open the configured V2 NSArmoire page in the system browser. |
| `POST` | `/shutdown` | Stop the helper process after the response is sent. |

The helper intentionally does not expose local game paths, process paths, stack traces, tokens, or cookies in API errors.

## Static catalog

Release packages should include:

```text
public/data/armoire-catalog.json
```

The helper uses this catalog to map cabinet entries and filter known appearance items.

## Release build

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\package-release.ps1 -Version 0.5.1
```

The script writes:

```text
dist/NSArmoireButler-v0.5.1-win-x64.zip
```
