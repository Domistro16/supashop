# SupaShop Mobile

This is the standalone Expo/React Native version of the SupaShop web app. It uses the existing Next.js API and does not ship mock data or a fallback backend.

## Configure locally

Copy `.env.example` to `.env` and set the HTTPS origin of the deployed web app:

```env
EXPO_PUBLIC_API_URL=https://app.example.com
```

Do not append `/api`; the mobile client adds it. A physical device cannot use `localhost`, so use a reachable HTTPS hostname or a LAN address for local development.

## Expo / EAS environment values

The linked EAS project is `domistros-team/supashop`. In the Expo dashboard open **Project settings → Environment variables → Add variable**, then create this project-wide value for each environment:

| Environment | `EXPO_PUBLIC_API_URL` value |
| --- | --- |
| development | Reachable development or staging SupaShop origin |
| preview | Staging origin for internal APK testers |
| production | Live SupaShop origin |

Use only an origin such as `https://app.yourdomain.com`, never `/api`. Set the visibility to **Plain text**: all `EXPO_PUBLIC_` values are embedded in the installed app and therefore must never contain a database URL, service-role key, Paystack secret, or any other secret.

The equivalent CLI workflow, from `mobile/`, is:

```bash
eas login
eas env:create --name EXPO_PUBLIC_API_URL --value https://staging.yourdomain.com --environment preview --visibility plaintext
eas env:create --name EXPO_PUBLIC_API_URL --value https://app.yourdomain.com --environment production --visibility plaintext
eas env:list --environment production
eas env:pull --environment development --path .env
eas build --platform android --profile preview
eas build --platform android --profile production
```

Changing the URL requires a new app build (and a new EAS Update bundle if updates are enabled); it cannot change an already-installed app.

## Run

```bash
cd mobile
npm install
npm run start
```

### Use E: for mobile build caches

This project is configured to store npm downloads in `E:\SupaShopCache\npm`. Before installing dependencies or running a local Android build, run the helper in the same PowerShell window:

```powershell
cd C:\Users\USER\supashop\mobile
. .\scripts\use-e-drive.ps1
npm install
npx expo run:android
```

It also puts Gradle and Android build caches on `E:` for that shell session. Cloud EAS builds still run on Expo's servers; download the finished APK/AAB to any folder on `E:`, for example `E:\SupaShopBuilds`.

The application supports staff sessions, active-shop access, product and barcode workflows, POS sales, sales payments, reporting, CRM, suppliers, staff, purchase orders, loyalty, expenses, branches, online-store controls, and the customer storefront.

## Wholesale / retail support

Products carry a retail piece price plus optional pieces-per-pack, pack name, and wholesale pack price. Admin sales and customer storefront checkout save the unit choice and use server-authoritative pricing. Receipts and order details retain the pack label and price.
