# Pills in Frame

Pills in Frame counts separated objects such as tablets, capsules and opaque marbles from a live camera or an imported photo. It is a static TypeScript web app. Camera frames and photos are processed in the browser and stay on the device.

## Using Pills in Frame

- Open the camera and place objects inside the guide, or import a photo to count across the whole image.
- Pause the camera to hold the current image and release the camera. Resume to begin live counting again.
- Adjust sensitivity, minimum size, maximum size or **Colour contrast only** while viewing the result.

Use even lighting and a plain, matte background that contrasts with the objects. Leave room between objects and around the edges. The detector samples the edges for a background estimate, then counts connected groups of contrasting pixels that pass its size and shape filters. Touching objects can merge, and reflections or shadows can affect the outlines and count.

## Local development

With Node.js 24 installed, run from the repository root:

```sh
node --disable-warning=ExperimentalWarning build.mjs
npx --yes serve@14 --listen tcp://127.0.0.1:8000 dist
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). The app needs a secure context for live camera access. HTTPS and loopback addresses such as 127.0.0.1 provide one. The build has no npm dependencies.

## GitHub Pages

In the repository, go to **Settings → Pages** and set the publishing source to **GitHub Actions**. The included workflow builds and deploys the app on pushes to `main` and can also be run manually from the **Actions** tab.

## AI-assisted development

This is an AI vibe-coding project. CornerSyrup set the direction and gave feedback from hands-on use. OpenAI Codex helped build the TypeScript app, including live camera counting, pause and resume, photo import, background segmentation, detection overlays and filtering controls. Codex also translated the interface into English and prepared the GitHub Pages workflow.

## Licence

[MIT](LICENSE)
