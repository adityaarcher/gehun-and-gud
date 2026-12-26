# Deploying for free (Neon database + Render web service)

You need three free accounts, all usable with "Sign in with GitHub": GitHub (you have it), Neon and Render.
Button names can change a little over time, but the steps stay the same.

## 1. Put the code on GitHub
Windows PowerShell (run in the folder that contains the downloaded zip):
```powershell
Remove-Item -Recurse -Force gehun-and-gud -ErrorAction SilentlyContinue
git clone https://github.com/adityaarcher/gehun-and-gud.git
cd gehun-and-gud
git rm -rq .
Expand-Archive ..\gehun-and-gud-v2.zip -DestinationPath . -Force
git add -A
git commit -m "Version 2: online shop with cart, orders, database and admin dashboard"
git push origin main
```
Mac or Linux:
```bash
rm -rf gehun-and-gud
git clone https://github.com/adityaarcher/gehun-and-gud.git
cd gehun-and-gud
git rm -rq .
unzip -o ../gehun-and-gud-v2.zip -d .
git add -A
git commit -m "Version 2: online shop with cart, orders, database and admin dashboard"
git push origin main
```
`git rm -rq .` removes the old version 1 files so they do not mix with the new ones.
Check on GitHub that you can see `server`, `public`, `package.json` and `render.yaml`.

## 2. Create the free database (Neon)
1. Go to https://neon.com and sign up (GitHub login works).
2. Create a project. Name it `gehun-and-gud`. Pick the region closest to you (for example Singapore or Mumbai if offered).
3. On the project dashboard choose **Connect**. Copy the **connection string**. It starts with `postgresql://` and ends with something like `?sslmode=require`.
4. Keep it private. It is your database password. Never put it in GitHub.
The app creates its tables and loads the 15 sample products by itself on first start.

## 3. Create the web service (Render)
1. Go to https://render.com and sign up with GitHub. Allow it to see the `gehun-and-gud` repository.
2. Choose **New +**, then **Web Service**, then pick the repository.
3. Settings:
   - Name: `gehun-and-gud` (this becomes the address `gehun-and-gud.onrender.com`)
   - Language/Runtime: Node
   - Branch: `main`
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: **Free**
4. Under **Environment Variables** add:
   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Neon connection string |
   | `ADMIN_PASSWORD` | a strong password you invent (at least 8 characters) |
   | `SESSION_SECRET` | any long random text |
   | `NODE_VERSION` | `22` |
5. Press **Create Web Service**. The first build takes about 3 to 5 minutes. When the log says the service is live, open the address shown at the top.

(Alternative: **New +**, **Blueprint**, pick the repository. It reads `render.yaml` and asks you for the two secret values.)

## 4. Check it
1. Open the Render address. The menu with 15 products should appear.
2. Add items, place an order, note the order number.
3. Open `/admin` (add it after the address), log in with your `ADMIN_PASSWORD`, and find the order.
4. Change its status, then track it again on the shop page. It should show the new status.

## 4b. Add your real photos
Open `/admin`, go to **Products** and upload a photo for each item. See `docs/PHOTOS.md` for sources and rules.

## 5. Things to know about the free plans
- Render's free service goes to sleep after about 15 minutes without visitors. The next visit takes up to a minute to wake it. Open the link yourself a few minutes before you submit it, and before the supervisor is likely to look.
- The database is separate (Neon), so orders and products survive restarts and redeploys.
- Free plans and screens change. If a button is named differently, look for the closest match.

## 6. Optional: AI-written replies
1. Create a key in Google AI Studio (https://aistudio.google.com).
2. In Render, add the environment variable `GEMINI_API_KEY`. Optionally set `GEMINI_MODEL` if the default model name is retired.
3. Without a key the assistant still works with its built-in recommender. Never put the key in the website files.

## 7. After deployment
- Send the live address so the PDF report can be updated.
- Share the admin password with the supervisor privately (not in the report or on GitHub).
- If you changed the repository name or the Render name, update the links in `README.md`.

## Troubleshooting
| Problem | Fix |
|---|---|
| Menu says it could not load | Wait a minute (service waking up) and refresh |
| Build fails on Render | Open the build log; check `NODE_VERSION` is 22 and the files are at the top level of the repository, not inside a folder |
| Orders disappear after a while | `DATABASE_URL` is missing or wrong. Check the Render logs for the warning |
| Cannot log in to /admin | Use the exact `ADMIN_PASSWORD` set in Render. Changing it restarts the service |
