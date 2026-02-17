# Stock.fun MVP (Solana Devnet)

Минимальный симулятор для демо: **не реальные акции, не реальные деньги**.

## Что внутри

- **On-chain:** Anchor программа `stockfun_mvp`.
- **Off-chain feeder:** скрипт `scripts/feeder.ts`, обновляющий mock oracle цену.
- **Frontend:** Next.js UI с wallet adapter, экраном котировки `BABA`, кнопками Buy/Sell и списком позиций.

## Архитектура MVP

### On-chain accounts

- `OraclePrice`
  - `symbol`, `price`, `last_updated`, `authority`.
- `Position`
  - `owner`, `symbol`, `side`, `entry_price`, `size`, `opened_at`, `status`, `closed_price`, `pnl_bps`.

### On-chain instructions

- `initialize_oracle(symbol, price)` — создает oracle PDA для тикера.
- `set_price(symbol, price)` — только `authority` oracle.
- `open_position(symbol, side, size, position_id)` — открывает позицию по текущей oracle цене.
- `close_position(position)` — закрывает позицию, считает `pnl_bps`.

## Быстрый старт (devnet)

### 1) Установка

```bash
npm install
npm --workspace frontend install
```

### 2) Build / deploy Anchor

```bash
anchor build
anchor deploy --provider.cluster devnet
```

### 3) Запуск feeder

```bash
npm run feeder -- --symbol BABA --start 75.00
```

### 4) Запуск frontend

```bash
npm run frontend:dev
```

Откройте `http://localhost:3000`, подключите devnet кошелек и откройте/закройте позицию по `BABA`.

## Ограничения MVP

- Это **симулятор**, никаких реальных брокеров или токен-переводов.
- Нет маржи, ликвидаций, funding, риск-движка.
- История графика на фронте хранится локально в памяти.
- В текущем виде UI предельно упрощен для демо-потока.

## Что позже

- Персистентная история котировок и сделок.
- Нормальный индексатор/бэкенд для чтения позиций.
- Более точная модель исполнения и комиссии.
- Улучшенный UX графика и управление несколькими активами.
