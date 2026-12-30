# Screenshots

None were captured. The cloud environment that built this prototype has no browser:
`npx playwright install --with-deps chromium` (run once from Workspace/) failed because browser
downloads are disabled there (`PLAYWRIGHT_DOWNLOAD_HOST` points at an unreachable address and
`/opt/pw-browsers` is empty), and no Chrome/Chromium/Firefox binary exists on the machine.
No screenshots were fabricated.

To capture them on a machine with a browser:

```sh
cd native/CloudResearch/Workspace
npm install && npx playwright install chromium
npm run screenshots   # World, Cinema, Light, Material, Render, Animate at 1440x900, 1920x1080, 2560x1440
```

Keep committed PNGs small (< 400 KB each); the visual review the brief asks for still needs to
happen on those captures.
