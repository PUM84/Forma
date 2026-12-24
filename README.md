# FORMA

Веб-приложение для ведения тренировок, питания и динамики веса. Эта общедоступная версия работает автономно, без регистрации и серверной базы данных.

**Открыть приложение:** [pum84.github.io/Forma/](https://pum84.github.io/Forma/)

## Возможности
- 68 упражнений: силовые, собственный вес, статика и кардио.
- Запись подходов, история и сохранение незавершённых тренировок.
- 280 блюд, состав и приготовление, порции, КБЖУ и собственные записи рациона.
- Дневник веса с графиком и редактируемый локальный профиль.
- Светлая и тёмная темы, адаптивный интерфейс, анимация с учётом prefers-reduced-motion.

Силовые подходы не требуют замера времени; статистика времени отражает только кардио и упражнения на время. КБЖУ блюд ориентировочные, а не индивидуальные рекомендации. Данные не синхронизируются между устройствами. Начальные примеры тренировок вымышлены. Сайт не использует облачную базу, API-ключи или аналитику.

## Запуск и проверка

Требуется современный браузер. Без npm-зависимостей и этапа сборки.

```sh
python3 -m http.server 8000
npm test
```

Открой http://localhost:8000. Тесты требуют Node.js 22 или новее. GitHub Pages публикует ветку main из корня репозитория.

## Архитектура

- `app.js`, `journal.js`, `exercises.js`: журнал и упражнения.
- `wellness.js`, `food-data.js`: питание, вес, профиль и расчёт КБЖУ.
- `index.html`, `styles.css`, `redesign.css`: интерфейс и анимации.
- `tests/`: проверки логики и взаимодействия.

## English

FORMA is a local-first fitness journal with exercise logging, food tracking, a body-weight chart and editable local settings. It runs without a backend, account or external UI libraries. Nutrition figures are estimates; strength sets require repetitions and load, not time. Cardio and timed exercises contribute to recorded activity duration. All user records stay in the current browser.

## Связь с разработчиком

- Telegram: [@mihalev_sa](https://t.me/mihalev_sa)
- Email: [sm.mailbox@yandex.ru](mailto:sm.mailbox@yandex.ru)
