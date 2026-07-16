# NSArmoire Butler

NSArmoire Butler is a Windows desktop application that reads the local FFXIV game process and hosts the complete NSArmoire Vue workbench inside its own WebView2 window.

The application only listens on `127.0.0.1`. Its UI, catalogs, and JSON API are served from the local release package. It does not upload wardrobe snapshots or catalog traffic to the public website.

Current MVP scope:

- Reads `ffxiv_dx11.exe`.
- Shows the complete wardrobe cleanup, collection, and character workspace inside the desktop GUI.
- Reads current character name and home world for snapshot identity.
- Locates glamour dresser, inventory, armoury, saddlebag, current retainer cache, retainer identities, and cabinet data using external process memory probes.
- Exposes `nsarmoire.snapshot.v1`.
- Emits `/probe.snapshotContentHash` so the embedded workbench refreshes only when readable wardrobe content changes.
- Emits per-instance `hq`, dye, quantity, and `spiritbond` fields for inventory-like containers when they are readable.
- Emits `character.name` and `character.world` when the character is loaded. Stable character ID is reserved for a later step.

## Run

```powershell
dotnet run --project .\NSArmoireButler.csproj
```

The executable opens one Windows GUI window. It does not launch an external browser. Closing the window stops the local static server and API.

Optional arguments:

```powershell
dotnet run --project .\NSArmoireButler.csproj -- --port 8015
dotnet run --project .\NSArmoireButler.csproj -- --pid 12345
dotnet run --project .\NSArmoireButler.csproj -- --allow-origin https://example.com
dotnet run --project .\NSArmoireButler.csproj -- --web-root "C:\path\to\armoire-web"
```

Default endpoint:

```text
http://127.0.0.1:8015
```

Health check:

```text
http://127.0.0.1:8015/health
```

The embedded workbench uses `http://127.0.0.1:8015/#/ffxiv/armoire?connect=1`. This loopback traffic never leaves the machine.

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
| `POST` | `/shutdown` | Stop the helper process after the response is sent. |

The helper intentionally does not expose local game paths, process paths, stack traces, tokens, or cookies in API errors.

## Static catalog

Release packages include the complete generated workbench under `web/`. The catalog used by both the UI and memory reader is:

```text
web/data/armoire-catalog.json
```

The helper uses this catalog to map cabinet entries and filter known appearance items. Source catalogs remain in the sibling V2 repository and are not copied twice into the release.

## Release build

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\package-release.ps1 -Version 0.5.2
```

The packaging script expects the sibling `NightingaleSilenceWebV2` repository by default. It runs the V2 `armoire-local` build, embeds the generated files, publishes the WPF/WebView2 application, and creates the zip. Pass `-V2Root` to override the repository path.

The script writes:

```text
dist/NSArmoireButler-v0.5.2-win-x64.zip
```
