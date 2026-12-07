# SmartMeet — веб-клиент (MVP)

Next.js (App Router, TypeScript) + Tailwind CSS. Контракт API: `../docs/API.md`.

## Запуск (PowerShell)

```powershell
cd web
npm install
Copy-Item .env.example .env.local   # при необходимости поправьте NEXT_PUBLIC_API_URL
npm run dev                          # http://localhost:3000
```

## Демо-режим (без бэкенда, для скриншотов)

```powershell
$env:NEXT_PUBLIC_DEMO = "1"; npm run dev
```

Откройте `http://localhost:3000/e/demo`. Чтобы вернуться к реальному API: `Remove-Item Env:NEXT_PUBLIC_DEMO`.

## Сборка

```powershell
npm run lint
npm run build
npm run start
```

## Страницы

- `/` — лендинг, ввод кода события
- `/e/[slug]` — профиль и вступление
- `/e/[slug]/feed` — рекомендации
- `/e/[slug]/matches` — взаимные мэтчи с контактами

Токен хранится в localStorage: `smartmeet:token:{slug}`.
