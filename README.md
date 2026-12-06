# REST API дошки оголошень

REST API для дошки оголошень з JWT-автентифікацією і контролем доступу. Анонімні
відвідувачі читають оголошення. Зареєстровані користувачі створюють оголошення, а
редагують і видаляють лише власні.

## Стек

Node.js, Express 5, Prisma 7, PostgreSQL, Zod 4, bcrypt, jsonwebtoken,
zod-to-openapi, Swagger UI, helmet, cors, express-rate-limit, pino, multer,
Cloudinary, Vitest.

## Запуск

Потрібні Node.js 22+ і Docker.

```bash
npm install
cp .env.example .env
npm run db:up
npx prisma migrate dev
npx prisma generate
npm run dev
```

У `.env` замініть `JWT_SECRET` на власний випадковий рядок, наприклад результат
`openssl rand -hex 32`.

Інші змінні в `.env`:

| Змінна                  | Призначення                                                        |
| ----------------------- | ------------------------------------------------------------------ |
| `ALLOWED_ORIGINS`       | Дозволені origins для CORS через кому                              |
| `CLOUDINARY_CLOUD_NAME` | Назва хмари Cloudinary                                             |
| `CLOUDINARY_API_KEY`    | Ключ API Cloudinary                                                |
| `CLOUDINARY_API_SECRET` | Секрет API Cloudinary                                              |
| `AUTH_RATE_LIMIT_MAX`   | Необов'язкова. Ліміт запитів до `/auth` за 15 хвилин, типово 10    |

Без ключів Cloudinary сервер запускається, а оголошення без фото працюють. Запит з
фото в такому разі повертає 500.

Документація: http://localhost:3000/api-docs

Тестові дані (3 користувачі з паролем `password123` і 18 оголошень):

```bash
npm run seed
```

Повторний запуск не створює дублікатів: оголошення цих трьох користувачів
перезаписуються.

Якщо у вас уже є PostgreSQL, пропустіть `npm run db:up` і вкажіть свій `DATABASE_URL`
у `.env`.

## Маршрути

| Метод  | Шлях                 | Опис                                      | Токен |
| ------ | -------------------- | ----------------------------------------- | ----- |
| POST   | `/auth/register`     | Реєстрація                                | Ні    |
| POST   | `/auth/login`        | Вхід                                      | Ні    |
| POST   | `/auth/refresh`      | Нова пара токенів за refresh-токеном      | Ні    |
| POST   | `/auth/logout`       | Вихід                                     | Так   |
| GET    | `/auth/me`           | Профіль поточного користувача             | Так   |
| GET    | `/announcements`     | Список: `search`, `sort`, `page`          | Ні    |
| GET    | `/announcements/:id` | Одне оголошення                           | Ні    |
| POST   | `/announcements`     | Створення, `multipart/form-data`, фото необов'язкове | Так   |
| PATCH  | `/announcements/:id` | Часткове оновлення власного оголошення, `multipart/form-data` | Так   |
| DELETE | `/announcements/:id` | Видалення власного оголошення             | Так   |

Захищені маршрути очікують заголовок `Authorization: Bearer <accessToken>`.

## Токени

Access-токен діє 15 хвилин, refresh-токен 7 днів. Refresh-токен зберігається в базі.
Під час входу старий токен користувача замінюється новим. Під час оновлення старий
токен видаляється і видається нова пара, тому повторно використати його неможливо.

## Фото оголошення

`POST /announcements` і `PATCH /announcements/:id` приймають лише
`multipart/form-data`. Фото передається в полі `image`: лише зображення, до 5 МБ.
Файл тимчасово зберігається в `uploads/`, завантажується в Cloudinary і видаляється
з диска. У базі зберігається тільки URL у полі `imageUrl`. Без фото `imageUrl`
дорівнює `null`.

```bash
curl -X POST http://localhost:3000/announcements \
  -H "Authorization: Bearer <accessToken>" \
  -F "title=Продам велосипед" \
  -F "description=Trek у відмінному стані, розмір рами L" \
  -F "price=8500" \
  -F "category=sale" \
  -F "image=@./bike.jpg"
```

## Безпека і логування

- `helmet` додає безпечні HTTP-заголовки до всіх відповідей.
- CORS дозволяє лише origins з `ALLOWED_ORIGINS`. Інший origin отримує 403
  `Not allowed by CORS`. Запити без заголовка `Origin` (curl, Postman) проходять.
- Маршрути `/auth/*` обмежені 10 запитами за 15 хвилин з однієї IP. Далі сервер
  повертає 429 `Too many requests, please try again later`.
- Кожен запит логується через `pino-http`. Окремо логуються реєстрація, вхід,
  створення оголошення і завантаження фото. Заголовки `Authorization`, `Cookie` і
  `Set-Cookie` у логах маскуються.

## Помилки

```json
{ "error": "Access denied" }
```

Помилки валідації мають статус 400 і поле `details`:

```json
{
  "error": "Validation failed",
  "details": { "body": ["title: Too small: expected string to have >=5 characters"] }
}
```

## Перевірка

```bash
npm run typecheck
npm test
```

`npm test` запускає Vitest у режимі спостереження, `npx vitest run` виконує тести
один раз. Тести не потребують бази і ключів Cloudinary: Prisma і Cloudinary в них
підмінені.

`npm run smoke` звертається до запущеного сервера і перевіряє всі маршрути. Він
робить більше 10 запитів до `/auth`, тому сервер для нього запускається з більшим
лімітом:

```bash
AUTH_RATE_LIMIT_MAX=1000 npm start
npm run smoke
```
