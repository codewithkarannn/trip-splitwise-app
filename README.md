# Trip Splitwise 🌍

A mobile-first travel expense splitting and trip planning app built with **Angular 20**, **TailwindCSS 4**, **DaisyUI 5**, and **Firebase**.

[![Live Demo](https://img.shields.io/badge/Live_Demo-splitwise.karanvishwakarma.in-570df8?style=flat-square)](https://splitwise.karanvishwakarma.in)

---

## Features

### 🔐 Authentication & Profiles
- **Google Sign-In** and instant **Guest Login** (Firebase Anonymous Auth)
- **Upgrade Guest → Google** anytime without losing any trips or expenses
- Editable display name, preset SVG avatars, Google photo, or initials
- Cross-trip **Profile Summary** (total spend, to pay, to get, net balance, per-person & per-trip breakdown; excludes demo trips)

### ✈️ Trip Management & Invites
- Create trips and join with 6-character share codes
- **Custom Invite Messages** with quick presets (`Friendly`, `Short`, `Action`), editable personal note, trip date, and clickable `?join=CODE` link preserved across sign-in
- Share invites via **WhatsApp**, **Copy Message**, or native mobile share sheet
- One-click **Goa Weekend (Demo)** sandbox trip preloaded with realistic members, expenses, custom splits, budget, itinerary, packing checklist, and notes

### 💸 Expenses, Categories & Custom Splits
- **7 Expense Categories:** Food, Stay, Travel, Fuel, Activities, Shopping, and Other — with card badges, category filter, and clickable spend breakdown chips
- **4 Split Methods:** `Equal`, `Exact ₹`, `Percent %`, and `Shares` with live validation and deterministic paise rounding
- Supports payer-excluded custom splits (e.g., paying for a friend's ticket)
- Switch between **My Expenses**, **All Expenses**, and **Activity Log**
- Search, sort (date, amount, title), and filter by category, date range, amount range, payer, member, and payment status

### 🧮 Settlements, Mutual Deductions & Activity Log
- Automatic **minimum-cash-flow** settlement simplification
- **See exact math** breakdown modal showing:
  - Expense-by-expense bills on both sides
  - True **direct mutual offset** canceled between two members
  - Clear **simplified transfer** notes when multi-person netting shifts an amount
  - Collapsible **canceled-out balances** (₹0 net pairs)
- **Who Paid What** member ledger (Paid Out, Own Share, Settled, Pending Net)
- Chronological **Activity Log** tracking both expenses and repayments with `paidAt` / `markedBy` timestamps
- Payer can confirm repayments with **Received**; debtors can tap **Pay**

### 📲 UPI Payments & WhatsApp Summary Share
- Save and manage your UPI ID in settings
- **Android:** generic `upi://pay` deep link chooser
- **iOS:** direct app buttons (GPay, PhonePe, Paytm, BHIM)
- **Desktop (+ mobile toggle):** local, privacy-safe **UPI QR code** generated in-browser (no third-party QR API calls) with PNG download and theme-safe white background
- **WhatsApp Trip Summary Share** with toggles for category breakdown, UPI IDs, and **Who Paid What**, plus automatic budget status and mutual-offset notes

### 🗺️ Trip Budget Meter & Planner
- **Trip Budget Meter** showing shared budget vs spent, warning (`>=75%`) and over-budget (`>=100%`) states, remaining balance, and automatic **per-person target**
- **Itinerary:** day-by-day schedule with auto-derived dates, times, Google Maps links, estimated costs, and one-click **Log as Expense**
- **Packing Checklist:** shared categorized checklist with completion progress bar, optional member assignment, filters (`All`, `Unpacked`, `Packed`, `Assigned to me`), and starter packs (`Essentials`, `Beach / Goa`, `Mountains / Trek`)
- **Group Notes:** real-time pinned, color-tagged shared notes for hotel check-ins, Wi-Fi codes, food spots, and emergency contacts

### 📱 Mobile-First Experience & Themes
- Sticky translucent mobile app bar, balanced touch targets, safe-area inset support, and iOS auto-zoom prevention
- Bottom-sheet modals on phones (`modal-bottom sm:modal-middle`)
- Floating **+ Add Expense** button on Trip Dashboard
- 30+ **DaisyUI** themes with live switcher

---

## Tech Stack

- **Frontend:** Angular 20 (standalone components & signals), TailwindCSS 4, DaisyUI 5, Lucide Angular
- **Backend:** Firebase Authentication & Cloud Firestore
- **QR Generation:** [`qrcode`](https://www.npmjs.com/package/qrcode) (client-side PNG data URL)
- **Testing:** Karma + Jasmine (`ChromeHeadless`)
- **Hosting:** Vercel

---

## Security (Firestore Rules)

[firestore.rules](firestore.rules) enforces strict member-scoped access:
- `/trips/{tripId}` — readable only by `request.auth.uid in resource.data.members`
- `/tripInvites/{shareCode}` — exact-key `get` lookup only (no `list`), immutable, creator-deletable, enabling join-by-code without exposing trips
- `isValidSelfJoin()` — non-members can only append their own `uid` to `members` on non-demo trips with a valid invite
- `/trips/{tripId}/expenses/{expenseId}` — member-scoped; non-payers can only update `settlements` (mark paid)
- `/trips/{tripId}/notes`, `/packingItems`, `/itinerary` — member-scoped read/write
- Default-deny catch-all rule at the bottom of the ruleset

---

## Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- Angular CLI
- A Firebase project with **Authentication** (Google + Anonymous) and **Cloud Firestore** enabled

### Installation

```bash
git clone https://github.com/YOUR_USERNAME/trip-splitwise-app.git
cd trip-splitwise-app
npm install
```

### Environment Variables

Create a `.env` file in the project root. `scripts/set-env.ts` reads these variables automatically before `npm start` and `npm run build`:

```env
NG_APP_API_KEY=
NG_APP_AUTH_DOMAIN=
NG_APP_PROJECT_ID=
NG_APP_STORAGE_BUCKET=
NG_APP_MESSAGING_SENDER_ID=
NG_APP_APP_ID=
```

### Run Locally

```bash
npm start
```

### Build & Tests

```bash
# Production build (runs set-env + ng build)
npm run build

# Run unit tests (utils & services)
npx ng test --watch=false --browsers=ChromeHeadless \
  --include='src/utils/*.spec.ts' \
  --include='src/services/share-summary-service.spec.ts' \
  --include='src/services/upi-service.spec.ts' \
  --include='src/services/profile-summary-service.spec.ts'
```

### Deploy

1. **Frontend (Vercel):** Set the 6 `NG_APP_*` environment variables in Vercel Project Settings and push to `main`.
2. **Firestore Security Rules:** Deploy rules after the frontend is live:
   ```bash
   firebase deploy --only firestore:rules
   ```

> **Note:** Opening the Dashboard once per account lazily backfills `/tripInvites/{shareCode}` docs for any trips created before member-scoped rules were enabled.

---

## Project Structure

```text
src/
├── app/                   # Root app & routes
├── components/
│   ├── dashboard/         # My Trips page, mobile app bar, create/join modals
│   ├── login-component/   # Google & Guest login
│   ├── profile/           # User profile, avatar picker, cross-trip summary
│   ├── shared/            # UserList & TripInviteModal
│   ├── theme-switcher/    # DaisyUI theme dropdown
│   ├── trip-activity-log/ # Who Paid What ledger & timeline
│   ├── trip-budget-meter/ # Shared & per-person budget progress card
│   ├── trip-dashboard/    # Main trip view, filters, expense modal, share modal
│   ├── trip-planner/      # Itinerary, Packing Checklist, Group Notes
│   ├── trip-settlements/  # You Owe / Owed to You + exact mutual deduction math
│   ├── upi-id-settings/   # Save/validate/remove UPI ID
│   └── upi-payment/       # Android/iOS deep links & desktop UPI QR code
├── constants/             # Preset avatars & expense categories
├── guards/                # Auth guard (+ ?join=CODE preservation)
├── models/                # TypeScript interfaces
├── services/              # Auth, Trip, Expense, Demo, Planner, UPI, Share, Profile
└── utils/                 # Pure split, settlement, log & budget calculators (+ specs)
```

---

## Live Demo

[splitwise.karanvishwakarma.in](https://splitwise.karanvishwakarma.in)

## Live Demo Walkthrough   
https://github.com/user-attachments/assets/fefe260a-cbe3-4124-a869-6084d0cbbaed
https://github.com/user-attachments/assets/db794adc-0fec-4739-8ad6-8be096964699
                               
