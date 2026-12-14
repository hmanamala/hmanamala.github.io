# Harsha Manamala — Aerospace Engineering Portfolio

Live site: **https://hmanamala.github.io**

## Folder Structure & Asset Paths

Drop your local files into the matching folders below before pushing to GitHub:

```text
hmanamala.github.io/
├── index.html
├── per.html
├── cms.html
├── nasa.html
├── frc.html
├── projects.html
├── contact.html
├── styles.css
├── app.js
└── assets/
    ├── Harsha_Manamala_Resume.pdf
    ├── models/
    │   ├── per27-aero.glb          (1.81 MB)
    │   ├── per27-bodywork.glb      (113 KB)
    │   ├── per26-full.glb          (21.6 MB)
    │   ├── 2025-00-opt.glb         (2.59 MB)
    │   └── 2025-01-opt.glb         (2.63 MB)
    ├── videos/
    │   ├── q-criterion-sweep.mp4
    │   └── cpt-sweep.mp4
    └── images/
        ├── per-render.png
        ├── per-cfd-plots.png
        ├── per-composites.jpg
        ├── foam-nesting.png
        ├── sar-drone.png
        ├── sign-language-glove.jpg
        ├── og-preview.png          (1200x630 link-preview card)
        ├── cms-comsol.png
        └── venus-rover.png
```

## Updating the Site Later

Whenever you add/rename assets or edit the site, run from inside this folder:

```powershell
git add .
git commit -m "Update portfolio assets"
git push
```

GitHub Pages automatically rebuilds your live site within ~1–2 minutes.

To remove the old IMMRSV page from the repo, delete `immrsv.html` and push:

```powershell
git rm immrsv.html
git commit -m "Remove IMMRSV page"
git push
```
