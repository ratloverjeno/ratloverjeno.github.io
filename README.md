# Rat Shop

A pet listing website with a built-in admin page. It's a static site built with [Vite](https://vite.dev),
hosted free on **GitHub Pages**, and shown on your own domain.

There is no server. When you log in and save from the admin page, the changes are committed straight
to this GitHub repository, and GitHub rebuilds the live site. **It goes live about a minute later.**

```
index.html            the public website
admin.html            the admin page (the Login button on the website opens it)
src/                  the code: site.js, admin.js, github.js (saving), rat3d.js (3D rat), config.js
public/data/pets.json all the shop text and pets (the admin page edits this)
public/media/         photos and videos
public/models/        the 3D rat
.github/workflows/    builds and publishes to GitHub Pages on every push (made by `npm run setup`)
```

## Try it in VS Code

1. Install [Node.js](https://nodejs.org) (version 20.19 or newer).
2. Open this folder in VS Code, then open a terminal (**Terminal > New Terminal**) and run:

       npm install
       npm run setup
       npm run dev

   `npm run setup` is only needed once: it puts the GitHub Pages workflow into `.github/workflows/`
   and a VS Code run config into `.vscode/`. Then your browser opens the site at
   http://localhost:5173, and edits to the code reload the page instantly.
   You can also press **F5** (Run and Debug > "Run the shop").

- `npm run build` builds the finished site into `dist/`. Then `npm run preview` shows that build.
- Logging in to the admin page here uses the **real** GitHub repository. Saves change the live site,
  not just your computer. Run `git pull` afterwards to bring those changes into this folder.

## Put it online (one-time setup)

### 1. Push this folder to GitHub
The easiest way: in VS Code, open the **Source Control** panel and click **Publish to GitHub**, then
choose **public repository** (GitHub Pages is free for public repos). Name it `rat-shop`.

### 2. Turn on GitHub Pages
On GitHub, open the repo, then go to **Settings > Pages > Build and deployment > Source**: choose **GitHub Actions**.
Then open the **Actions** tab, click **Deploy to GitHub Pages**, and click **Run workflow** (after this,
it runs by itself on every change). When it finishes, your site is at
`https://YOUR-USERNAME.github.io/rat-shop/`.

### 3. Use your own domain
1. **Settings > Pages > Custom domain**: type your domain (e.g. `ratshop.com`), click Save.
2. At the company where you bought the domain, add these DNS records:
   - For `ratshop.com`: four **A** records pointing to
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - For `www.ratshop.com`: a **CNAME** record pointing to `YOUR-USERNAME.github.io`
3. DNS can take up to a day. Once the domain check passes on the Pages settings page, tick **Enforce HTTPS**.

GitHub's guide: <https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site>

### 4. Make your admin login (a GitHub token)
1. Go to <https://github.com/settings/personal-access-tokens/new>.
2. **Repository access**: *Only select repositories*, then pick `rat-shop`.
3. **Permissions > Repository permissions > Contents**: *Read and write*.
4. Generate it and copy it. On your website click **Login** and paste it. With "Stay logged in"
   ticked, that browser remembers it.

Treat the token like a password. It can only change this one repository. If you lose it or it
leaks, delete it on GitHub and make a new one. Tokens expire on the date you picked, so make a new one then.

If the admin page can't find your repo by itself, put its name in `src/config.js`
(e.g. `export const GITHUB_REPO = 'jane/rat-shop';`).

## Notes
- **Photos** over 2000px are shrunk before uploading, so pages load fast. GIFs are kept as they are.
- **Videos** are uploaded as they are (MP4, under 50 MB each) and play on a loop on the website.
  Trim long phone videos first: big videos are slow for visitors on phones.
- Removing a photo in the admin takes it off the website. The file stays in the repo's history.
- Everything in a public repository, including `pets.json`, can be seen by anyone, so don't put
  private information in it.
- The 3D rat is "Black Rat" by Nestaeric on Sketchfab (CC BY 4.0). Keep the credit in the footer.
