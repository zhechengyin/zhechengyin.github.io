# Zhecheng Yin · Academic Profile

An English-language personal website with an introduction, education, research experience, work experience, and publications.

## Local preview

From the project directory, run

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open <http://127.0.0.1:8000/> on the same computer. Refresh after editing and press Ctrl+C to stop the server.

## Editing

Edit the biography and entries in `docs/index.html`. Layout and colors are in `docs/style.css`. The section navigation and one-time entrance animations are in `docs/motion.js`. The light and dark themes are in `docs/style.css` and `docs/theme.css`. The page respects the system’s reduced-motion preference.

The 3D demo lives in `docs/neural-interface/`: `boards.js`, `laptop.js` and `monkey.js` hold the models, `cores.js` the view inside the STM32, `scene.js` the camera and signal effects, `gui.js` the control panel, and `simulation.js` the simulated recording and decoder. After changing any of these files, raise the `?v=` number in the import URLs so browsers load the new version.

The impedance workflow demo lives in `docs/circuit-story/`: `story.js` holds the text for each step, `scene.js` the 3D views, `flow.js` the production line, the views inside its two gates and the agent, and `data.json` the precomputed example (a measured curve, three fitted circuits, sample curves and the simplified circuit). It reuses the Three.js copy in `docs/neural-interface/vendor/` and has its own `?v=` numbers.

The static files in `docs/` can also be used as a GitHub Pages publishing source when the site is ready to share.
