# HRIS Asuncion

Web version of the LGU-Asuncion Employees Directory workbook, for the Municipal Human Resource Management Office. Built with Next.js and a Postgres database, ready to deploy on Vercel.

## What it does

| Area | Pages |
|---|---|
| Records | Dashboard, Employee Search (profile with photo), Encoding (add / correct, with the CSC panel and "load next incomplete"; Upload PDS to update an employee or enroll a new one from the CSC Personal Data Sheet in Excel), Master List (filters, columns, .xlsx), Alerts (step increments, loyalty, retirement, contracts, birthdays, pre-retirement), Data Check |
| Plantilla & CSC | Plantilla Items (matched to employee records; separated incumbents count as vacant), IGHR (CSC) — Plantilla, Casual-Contractual and JO-COS lists with missing-information check, downloaded as .xlsx |
| Documents | Certificate of Employment (with or without salary), Service Record and Report Builder (summary counts or employee lists, filters, signatories), all printed on the HRMO letterhead banner and contact footer — print or save as PDF |
| Performance & L&D | IPCR Ratings (one by one or CSV upload with spelling-tolerant name matching), Trainings (one by one, or upload a .xlsx/.csv of training records or an attendance list), Service History (upload filled Service Record files in the HRMO template layout, organized view per office/station with date checks, and download the Service Record as .xlsx or print/PDF on the HRMO letterhead), Photo Import (many pictures at once, matched by file name) |
| System | Change Log (every change, with the name typed at sign-in), Settings & Import (letterhead, signatories, offices, workbook import, JSON backup / restore) |

Everyone signs in with one shared office password and types their name, which is recorded in the Change Log.

## Deploy on Vercel (about 15 minutes)

1. **Put the code on GitHub.** Create a new private repository on github.com (for example `hris-asuncion`), then upload the contents of this folder (drag the files into "Add file → Upload files", or use `git push`). Do not upload `node_modules`, `.next` or `.data` if you have them.
2. **Import it in Vercel.** At vercel.com choose **Add New… → Project**, pick the repository and click **Deploy**. The first deploy builds but you cannot sign in yet — that is expected.
3. **Add the database.** In the project open **Storage → Create Database → Neon (Postgres)**, create it and connect it to the project. Vercel adds `DATABASE_URL` for you. The app creates its table by itself on first use.
4. **Set the password.** In **Settings → Environment Variables** add:
   - `APP_PASSWORD` — the office password the HRMO staff will use
   - `SESSION_SECRET` — any long random text (for example 40 random letters and numbers)
   - optional: `NEXT_PUBLIC_APP_NAME` (default `HRIS Asuncion`) and `NEXT_PUBLIC_APP_SHORT` (default `HRIS`, the letters in the round logo)
5. **Redeploy.** Go to **Deployments**, open the menu on the latest one and choose **Redeploy** so the new settings take effect.
6. **Load the current data.** Open the site, sign in, go to **Settings & Import**. In Google Sheets open the Employees Directory and choose **File → Download → Microsoft Excel (.xlsx)**; pick that file and click **Import now**. Employee records, plantilla items, IPCR ratings, trainings, service history, the change log and the office list are brought in. From then on the web app is the record to update — not the spreadsheet.
7. **Photos.** Photos kept in Drive or Canva are not inside the .xlsx. Upload them on **Photo Import** (name each file after the employee, e.g. `DELA CRUZ, JUAN A.jpg`) or one at a time on each profile.

To change the letterhead, replace `public/letterhead-header.png` and `public/letterhead-footer.png` (keep the same width-to-height shape).

Optional: put the municipal seal as `public/seal.png` (transparent PNG) to show it faintly behind the logo on the login page.

## Good to know

- Certificates and reports are printed from the browser: click **Print / Save as PDF** and choose "Save as PDF" as the printer for a PDF copy.
- The IGHR download uses the CSC column headings and order. If the CSC sends its own template file, copy the rows into it.
- Use **Settings → Download backup** now and then to keep a copy outside the system.
- Changing the password: edit `APP_PASSWORD` in Vercel and redeploy; everyone is signed out.

## Run on your own computer (optional)

Install Node.js 18 or newer, then in this folder run `npm install` and `npm run dev`, and open http://localhost:3000. Without `DATABASE_URL` the data is kept in `.data/db.json` and the password is `hrmo`.
