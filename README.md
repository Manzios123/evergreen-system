# Evergreen

**Monitoring and reporting for Roots & Shoots Rwanda.**

Evergreen helps programme teams organise school activities, collect reports and surveys, manage supporting media, and review programme progress. It brings administrators, coordinators, facilitators, and volunteers into a shared monitoring workflow.

This repository contains the Evergreen web frontend. It communicates with a separately managed backend API; the Cloudflare Worker, D1 database, and R2 storage configuration are not included in this frontend repository.

## Features

- Role-specific dashboards and navigation for programme teams.
- School and contact management.
- Pilot, activity, and assignment interfaces.
- Activity reporting, participant information, and review workflows.
- Survey templates, assignments, and response interfaces.
- Supporting photo and media workflows.
- Analytics, notifications, and data exports.
- User administration and account setup interfaces.
- Responsive layouts and locale routing for English, Kinyarwanda, and French.

Availability depends on the deployed frontend and backend versions, account permissions, assignments, and enabled features. Locale routing does not guarantee every screen is fully translated.

## Technology

| Area | Tools |
| --- | --- |
| Application | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Forms and validation | React Hook Form, Zod |
| Server-state queries | TanStack Query |
| Charts | Recharts |
| Localisation | next-intl |

## Structure

```text
public/             Static assets and application icons
src/app/            Application routes and locale-specific role interfaces
src/components/     Shared and feature-specific UI components
src/lib/            API clients, types, and utilities
src/i18n/           Locale routing and localisation configuration
package.json        Frontend dependencies and scripts
```

## Local development

Use a maintainer-approved Node.js environment and the existing project dependencies. For work inside the parent Evergreen workspace, follow its AGENTS.md instructions, including restrictions on package-manager commands and dependency changes. A fresh dependency installation procedure should be agreed with the maintainer.

Obtain the approved local connection settings and test account from the project maintainer. Keep environment files private. The frontend requires a compatible backend; it does not start backend services or create database records.

With dependencies already available, run these commands from this repository's root:

```powershell
node node_modules/next/dist/bin/next dev
```

Open the local URL printed by Next.js and visit `/en/login`. Use an account provisioned for the selected development environment.

For a production build and local serving of that build:

```powershell
node node_modules/next/dist/bin/next build
node node_modules/next/dist/bin/next start
```

Confirm the environment configuration with the maintainer before building. Never place secrets in browser-delivered configuration.

## Verification

For code changes, run the checks appropriate to the affected feature. With existing dependencies available, the frontend's configured linter can be invoked directly:

```powershell
node node_modules/eslint/bin/eslint.js .
```

In an isolated test environment, verify:

- Login and navigation for the affected roles.
- Correct school, pilot, and assignment visibility.
- Activity and survey workflows, including validation failures.
- Report submission and review where applicable.
- Media access and relevant exports.
- Mobile layouts and affected locale routes.
- Backend rejection of unauthorised operations when access rules change.

A hidden button is not a permission boundary. Role and assignment changes must be checked against backend validation as well as the UI.

## Deployment and maintenance

Deploy through the maintainer's approved frontend hosting workflow. Confirm the API origin, backend compatibility, environment configuration, and release checks before publishing. Building this frontend does not deploy the backend or migrate its database.

Keep changes small and reviewable. Production D1 data is managed separately and is the source of truth; local data must not be used to overwrite it. Changes to roles, assignments, report ownership, media deletion, or database structure require coordinated backend review and the applicable backup and rollback plan.

Do not commit credentials, local environment files, or private programme data. Report suspected security issues directly to the project maintainer without placing sensitive details in public issues.

## License

No project-level license file was found in this repository during review. Confirm licensing with the project owner before redistributing the application. Dependency licenses do not establish the license of Evergreen itself.
