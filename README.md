# Nemean Partners Factory

This project is the web app factory for Nemean Partners. It keeps the extracted source apps in `source-zips/`, lets you compose reusable modules in a button-led workflow, and offloads the selected modules into a standalone folder under `generated-apps/`.

## Run the builder

```bash
npm install
npm run dev
```

Open `http://localhost:3000/`.

Run the local helper when you want the web buttons to write folders, create zip files, open folders, or start generated app previews on this Mac:

```bash
npm run api
```

Live Firebase Hosting URL:

```text
https://nemean-partners-factory.web.app
```

Firebase project:

```text
Project ID: nemean-partners-factory
Project Number: 978432338857
Web App ID: 1:978432338857:web:254a67794aef51dd60b2b8
Console: https://console.firebase.google.com/project/nemean-partners-factory/overview
```

## Create an app from modules

```bash
npm run create-app -- --name "client-admin" --modules core-admin-shell,crm-customers,messaging-sms
```

List available module ids:

```bash
npm run create-app -- --list
```

Generated apps are written to `generated-apps/<app-name>/`.

Package a generated app as a zip:

```bash
npm run zip-app -- --name "client-admin"
```

Archives are written to `archives/<app-name>.zip`.

## Source apps

- `source-zips/admin-modules`: admin shell, white-label portal, cafe/customer/admin flows.
- `source-zips/repairsync-sms`: repair operations, CRM, SMS, invoices, Xero, inventory, server routes.
- `source-zips/clickdin`: social/chat app, mobile wrappers, push notification patterns.

## Deployment Shape

1. Use this project as the factory app.
2. Generate a standalone folder for the target app.
3. Review copied imports because the source modules came from separate apps.
4. Merge exported Firebase rules from `firebase/<source-app>/`.
5. Add Firebase, Google Cloud, Stripe, Xero, SMS, and email environment values as needed.
6. Deploy static frontend to Firebase Hosting.
7. Deploy server/API routes to Cloud Run when the generated app includes server files.

The generator intentionally preserves source modules and writes a manifest instead of silently merging every Firebase rule or dependency. That keeps production review explicit before a generated app is deployed.

## Product Direction

The right shape is both:

- The builder remains its own web app for selecting modules, creating manifests, and tracking the app recipe.
- Generated apps are exported as standalone folders and zip archives so they can be reviewed, customized, committed, and deployed independently.

Deploying generated apps from inside the builder is a good phase-two feature, but it should go through a backend service, not direct browser credentials. The safer design is a Cloud Run deployment worker that receives a selected manifest, creates a build artifact, checks required env vars/Firebase rules, and then deploys with a locked-down service account.

The builder can be purely web-based for app design, module selection, saved recipes, and cloud-generated downloads. It only needs the local Mac helper for writing generated folders directly to this computer. To remove the local helper entirely, move the `create-app` and `zip-app` work into Cloud Run and store generated archives in Cloud Storage.

## Button Workflow

The UI is designed to avoid showing terminal commands:

- `Create app folder`: creates `generated-apps/<app-name>`.
- `Setup localhost`: starts a generated app preview when the generated app can run.
- `Download zip`: creates `archives/<app-name>.zip`.
- `Open folder`: opens the generated folder in Finder so it can be continued in Codex.
