# Release checks

GitHub Actions verifies formatting, lint, types, units, production build, startup budget, and Chromium tests on pushes to main. GitHub Pages is not enabled.

Before publishing, test the actual HTTPS build on an iPhone in Safari and a desktop browser:

1. Cold load on a throttled mobile connection; confirm the shelf is usable and no encoder files are fetched.
2. Deny camera permission, then enable it and retry. Make a square, portrait, and landscape project.
3. Capture, background and return, rotate, resume, close to the shelf, and reopen. Verify framing and that the camera releases when leaving the editor.
4. Adjust FPS and Ghost controls, delete a middle frame, undo, and reload to verify autosave.
5. Export a short MP4. Confirm frames are in order, dimensions and duration match, and no audio track is present. Try about one minute at 720p. If iPhone export fails, export a project file and verify video export on a supported desktop browser.
