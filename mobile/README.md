# SupaShop Mobile

This is the standalone Expo/React Native replica of the SupaShop web app. It is intentionally isolated in `mobile/`; nothing in the web interface was removed or replaced.

Every screen reads and writes through the existing Next.js API. The app does not ship mock data or a fallback API.

## Configure

Copy `.env.example` to `.env` and set the public HTTPS origin for the existing deployed web app:

```env
EXPO_PUBLIC_API_URL=https://app.example.com
```

Do not append `/api`. The client adds it automatically. A physical device cannot use `localhost` for the server running on your development computer; use a reachable HTTPS host or your computer's LAN address for local development.

## Run

```bash
cd mobile
cmd /c npm install
cmd /c npm run start
```

Then open the project in an Android/iOS simulator or a development build. The app includes:

- Secure staff sessions with bearer-token and selected-shop handling.
- Mobile refresh-token support through the web API's `X-SupaShop-Client: mobile` contract.
- Dashboard, products, barcode scanning, POS sales, sales payments, reports, calendar, customers, suppliers, staff, roles, purchasing, loyalty, debtors, expenses, branches, online-store controls, onboarding, and profile screens.
- Customer storefront catalog, cart, checkout, customer account/orders, and payment proof uploads.

The native visual system mirrors the web app's Outfit font, SupaShop brand palette, cards, light/dark surfaces, spacing, radius, status colors, and navigation hierarchy.

## Backend additions included

The web API was extended without removing web behavior so the native app can remain API-only:

- Mobile-only refresh-token responses for sign-in, sign-up, refresh, and logout.
- Public storefront catalog data (only safe in-stock product fields).
- Customer-authorized order details and a public guest-order detail route matching the existing public web checkout behavior.
- Standard bearer-token verification for owner-only shop settings and featured-product endpoints.
