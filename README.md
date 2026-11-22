# OneField

Field data and reports for environmental consulting firms: firms assign jobs to
field technicians, techs record logs, samples and photos on site, and the app
checks the data and drafts the report for a reviewer to sign.

- Project rules: [`CLAUDE.md`](CLAUDE.md)
- Folder map: [`docs/structure.md`](docs/structure.md)

## Built with

Next.js and TypeScript, Supabase (database and sign-in), hosted on Vercel.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install the packages (once, and after packages change). |
| `npm run dev` | Run the app on your computer at http://localhost:3000 (needs `.env.local`, see `.env.example`). |
| `npm test` | Run the automated checks. |
| `npm run lint` | Check the code for common mistakes. |
| `npm run build` | Build the app the way Vercel does. |
