## Запуск

Требования: Docker и Docker Compose.

```bash
cp .env.example .env
docker compose up
```

Сервис поднимается на http://localhost:3000.  
MongoDB — `localhost:27017`, Redis — `localhost:6379`.

### Создание тестового мерчанта

После первого запуска выполните seed внутри контейнера:

```bash
docker compose exec app npm run seed
```

Команда выведет `_id` мерчанта и `webhookSecret` — они понадобятся для запросов к API.

## API

### POST /invoice

Создать счёт.

```
POST /invoice
Content-Type: application/json

{
  "amount": 10000,
  "currency": "USD",
  "merchantId": "<ObjectId мерчанта>"
}
```

`amount` — целое число в минимальных единицах валюты (копейки, центы и т.п.).

Ответ `201`:
```json
{
  "invoiceId": "...",
  "amount": 10000,
  "fee": 200,
  "amountToReceive": 9800,
  "currency": "USD",
  "status": "pending"
}
```

### POST /webhook

Приём статуса оплаты от платёжной системы.

Обязательные заголовки:
- `X-Signature` — HMAC-SHA256 от тела запроса (hex), ключ — `webhookSecret` мерчанта
- `X-Timestamp` — Unix-время в секундах (принимается в пределах ±5 минут)
- `X-Nonce` — уникальный идентификатор запроса (UUID или случайная строка)

```
POST /webhook
Content-Type: application/json
X-Signature: <hmac-sha256-hex>
X-Timestamp: 1717000000
X-Nonce: <uuid>

{
  "invoiceId": "...",
  "status": "paid"
}
```

`status` — `paid` или `failed`.

При повторной доставке уже обработанного инвойса возвращает `200` с полем `alreadyProcessed: true` без повторного зачисления.

### GET /invoice/:id

Получить статус счёта.

```
GET /invoice/664f1b2c3e4a5b6c7d8e9f00
```

## Тесты

Тесты используют MongoDB в памяти (`mongodb-memory-server`) и мок Redis. Запускать можно локально без Docker:

```bash
npm install
npm test
```

## Допущения

**Суммы хранятся в минимальных единицах валюты (целые числа).** Например, 100 USD = 10000 центов. Это стандартная практика в платёжных системах (Stripe, и др.) и исключает ошибки с плавающей точкой. `amount` в запросе должен быть положительным целым.

**Мерчанты создаются через seed-скрипт, а не через API.** ТЗ не требует регистрации пользователей. Seed добавляет одного демо-мерчанта с `feePercent: 0.02` (2%). В реальном проекте был бы административный API или миграции.

**`webhookSecret` мерчанта — это общий секрет**, который должен быть известен платёжной системе. Подпись считается как `HMAC-SHA256(rawBody, webhookSecret)`. В seed-скрипте используется значение `demo-secret-change-in-production` — в продакшене оно должно быть заменено на криптографически стойкий секрет.

**Идемпотентность `paid`-зачисления** обеспечивается атомарным `findOneAndUpdate` с условием `status: 'pending'`. Два одновременных webhook с `paid` не могут оба обновить инвойс — MongoDB гарантирует атомарность на уровне документа.

**Nonce хранится в Redis** с TTL = `2 × WEBHOOK_TIMESTAMP_TOLERANCE` (по умолчанию 10 минут). Это чуть длиннее окна допустимого timestamp, что исключает ситуацию, когда nonce истёк раньше, чем истёк timestamp.

**Проверка подписи происходит до записи nonce в Redis.** Таким образом, невалидные запросы не расходуют пространство в Redis.

**Кэширование мерчантов в Redis** (`MERCHANT_CACHE_TTL`, по умолчанию 60 секунд) снижает нагрузку на MongoDB на горячих путях (`POST /invoice` и `POST /webhook`).
