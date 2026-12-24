# FORMA | Training journal

FORMA is a responsive, local-first fitness journal. This repository is a **standalone portfolio demonstration** adapted from FORMA 2.1.1, not the live private application.

**Live demo:** [pum84.github.io/Forma/](https://pum84.github.io/Forma/)

## Features
- Searchable catalogue of 68 exercises in seven categories.
- Four entry types: weighted sets, bodyweight repetitions, timed exercises and distance-based activity.
- Date-based workout drafts, set validation, editing and deletion.
- Workout history, active exercise time, sets and seven-day activity chart.
- Local persistence, fictional starter workouts, reset control and light/dark themes.

No registration, personal profile, backend, cloud database, API keys, analytics or external resources are included. The demo does not prescribe nutrition or exercise targets. The example records are invented. The active-time metric excludes rest. The strength volume metric is recorded external load multiplied by repetitions, not total work or an energy estimate.

## Run locally

Requires a modern browser. No npm dependencies or build step.

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. Alternatively, run `npm start`.

## Test

```sh
npm test
```

The automated Node.js tests cover the journal domain, exercise validation, local-storage round trips, draft preservation, duplicate-date prevention and recovery from malformed storage. A separate mocked-DOM test exercises the UI handlers for adding and editing sets, completing a workout, reloading history, searching the catalogue and resetting sample data. The tests do not require a live account.

## Architecture

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Responsive, accessible UI and themes |
| `app.js` | Views, interaction, rendering and local state |
| `exercises.js` | Exercise catalogue and entry validation |
| `journal.js` | Pure journal operations, date rules, storage and totals |
| `tests/journal.test.mjs` | Domain regression tests |
| `tests/ui-flow.test.mjs` | Mocked-DOM interaction regression test |

## Deploy your own copy

Create a **new, separate** GitHub repository, for example `forma-portfolio-demo`. Upload the contents of this folder, not the folder itself. In the new repository: Settings → Pages → Build and deployment → Deploy from a branch → main / (root) → Save. Do not upload anything from a private production repository. All asset paths are relative and no secrets or environment variables are needed.

## Русская версия

Публичная демонстрация журнала тренировок. Работает без регистрации и сетевых запросов, записи хранятся в localStorage отдельного браузерного origin. В истории изначально только вымышленные примеры. Данные не синхронизируются между устройствами. Сброс удаляет только записи этого демо. Для публикации используй отдельный публичный репозиторий и GitHub Pages; рабочий проект не требуется менять.
