# Paola Milán — Portfolio (GitHub Pages Build)

Static, portable-path build of `site/` designed for **GitHub Pages** (including project subpath URLs such as `https://<username>.github.io/<repo-name>/`).

## Deploy to GitHub Pages

1. Create a new GitHub repository (e.g., `paola-milan-portfolio`).
2. Push the contents of `site-github/` to the `main` branch:
   ```bash
   cd site-github
   git init -b main
   git add .
   git commit -m "Deploy Paola Milan portfolio to GitHub Pages"
   git remote add origin https://github.com/<username>/<repo-name>.git
   git push -u origin main
   ```
3. In GitHub, open **Settings → Pages**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` / `/ (root)` → **Save**.

Your site will go live at `https://<username>.github.io/<repo-name>/` within ~1 minute.

## Notes
- Includes `.nojekyll` so GitHub Pages serves static assets directly.
- Includes `noindex, nofollow` on every page and `robots.txt` (`Disallow: /`) to keep the portfolio unlisted from search engines.
- All internal links, responsive `srcset`s, video sources, lightboxes, and scripts use portable relative paths so the site works identically under a project subpath or custom root domain.
