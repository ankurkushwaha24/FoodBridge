# FoodBridge

**Rescue Food. Reduce Waste. Feed Communities.**

FoodBridge is a full-stack MERN platform that connects food donors (restaurants, cafes, hostels, event organizers, and food businesses) with admin-verified NGOs and community volunteers to coordinate surplus edible food rescue, track deliveries in real time, and measure platform impact using live database records.

---

## Problem Statement

Restaurants, cafes, hostels, and event organizers frequently have safe, edible surplus food at the end of service, while local NGOs and community kitchens struggle to discover available food in time and coordinate pickup logistics.

## Solution

FoodBridge centralizes surplus food listing, NGO verification, atomic claim reservation, volunteer pickup/delivery tracking, real-time notifications, and post-delivery feedback into a single role-based web application.

---

## Key Features

- **Four Role-Based Portals**: Dedicated dashboards and permissions for **Donor**, **NGO**, **Volunteer**, and **Admin**.
- **Security & Authentication**: JWT stored in HTTP-only cookies, `bcrypt` password hashing, `helmet`, restricted `cors`, auth rate limiting, input validation (`express-validator`), and no public admin self-registration.
- **NGO Verification Workflow**: NGOs upload registration documents to a private directory (`/uploads/private/verifications`), accessible only to admins and the owning NGO via `/api/files/verifications/:storedName`.
- **Concurrency-Safe Claims & Tasks**:
  - Atomic `findOneAndUpdate` reservation prevents multiple NGOs from claiming the same donation.
  - Expired donations are automatically marked `Expired` and blocked from claims.
  - Atomic volunteer task acceptance prevents two volunteers from accepting the same assignment.
- **Real-Time & Persistent Notifications**: Powered by Socket.IO + MongoDB `Notification` records.
- **Food Safety & Handling Controls**: Preparation timestamps, safe collection deadlines, allergen disclosures, storage instructions, user reporting, and clear disclaimers that FoodBridge coordinates donations and does not certify food as safe.
- **Real Database Analytics**: Admin dashboard charts (`Recharts`) and public impact counters computed directly from MongoDB aggregations.

---

## Technology Stack

- **Frontend (`apps/web`)**: React 18, Vite, JavaScript, Tailwind CSS, React Router, Axios, Lucide React, Recharts, Socket.IO Client
- **Backend (`apps/api`)**: Node.js, Express.js, MongoDB, Mongoose, JWT, HTTP-only cookies, bcryptjs, Socket.IO, Multer, Helmet, express-rate-limit, express-validator
- **Testing & Quality**: Vitest, Supertest, `mongodb-memory-server`, `@testing-library/react`, ESLint

---

## Architecture & Project Structure

```
FoodBridge/
├── .env.example
├── .gitignore
├── package.json            # npm workspaces (apps/api, apps/web)
├── README.md
└── apps/
    ├── api/                # Express + Mongoose + Socket.IO backend
    │   ├── src/
    │   │   ├── config/     # env.js, db.js
    │   │   ├── middleware/ # auth.js, upload.js, validate.js, errorHandler.js
    │   │   ├── models/     # User, Donation, DonationRequest, VolunteerAssignment, NGOVerification, Notification, Feedback, Report
    │   │   ├── routes/     # auth, donation, request, volunteer, ngo, admin, notification, feedback, report, file
    │   │   ├── services/   # notificationService.js, statusTransitions.js
    │   │   ├── scripts/    # seedAdmin.js
    │   │   └── tests/      # foodbridge.integration.test.js
    └── web/                # React + Vite + Tailwind frontend
        └── src/
            ├── api/        # Axios client
            ├── components/ # Layout, UI, Donations
            ├── context/    # AuthContext, SocketContext, ToastContext
            ├── pages/      # Public, Shared, Donor, NGO, Volunteer, Admin
            └── tests/      # App.test.jsx
```

---

## Database Design (Mongoose Models)

1. **User**: Profile, role (`donor`, `ngo`, `volunteer`, `admin`), city/address, donor business metadata, NGO verification status, volunteer availability.
2. **Donation**: Unique `donationCode`, donor ref, category, quantity/unit, `preparedAt`, `expiresAt`, pickup address, dietary type, allergens, storage instructions, status lifecycle (`Available` → `Requested` → `Approved` → `Assigned` → `Picked Up` → `Delivered` → `Completed`, plus `Expired`/`Cancelled`).
3. **DonationRequest**: Links `donation`, `ngo`, and `donor`, with a partial unique index preventing duplicate active requests per NGO.
4. **VolunteerAssignment**: Links `donation`, `request`, `donor`, `ngo`, and `volunteer`, with a partial unique index ensuring one active assignment per donation.
5. **NGOVerification**: Stores organization registration details, private document metadata, review status, and audit `history`.
6. **Notification**: Persistent in-app notifications per recipient with `isRead` tracking.
7. **Feedback**: Post-completion ratings/comments with unique `(donation, reviewer)` constraint and admin moderation flag.
8. **Report**: Safety/abuse reports with status tracking (`open`, `investigating`, `resolved`, `dismissed`).

---

## API Endpoints Overview

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/avatar`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **Donations**: `GET /api/donations`, `GET /api/donations/:id`, `POST /api/donations`, `PATCH /api/donations/:id`, `POST /api/donations/:id/cancel`, `GET /api/donations/donor/my`
- **Requests**: `POST /api/requests`, `GET /api/requests/ngo/my`, `GET /api/requests/donor/my`, `POST /api/requests/:id/approve`, `POST /api/requests/:id/reject`, `POST /api/requests/:id/cancel`, `POST /api/requests/:donationId/confirm-receipt`
- **Volunteer**: `GET /api/volunteer/tasks/available`, `GET /api/volunteer/assignments/my`, `GET /api/volunteer/available-volunteers`, `POST /api/volunteer/assign`, `POST /api/volunteer/assignments/:id/accept`, `POST /api/volunteer/assignments/:id/status`
- **NGO**: `GET /api/ngo/verification/my`, `POST /api/ngo/verification`
- **Admin**: `GET /api/admin/dashboard`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `GET /api/admin/verifications`, `POST /api/admin/verifications/:id/approve`, `POST /api/admin/verifications/:id/reject`, `GET /api/admin/donations`, `GET /api/admin/volunteers`, `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`
- **Notifications, Feedback, Reports, Private Files**: `/api/notifications`, `/api/feedback`, `/api/reports`, `/api/files/verifications/:storedName`

---

## Local Setup & Installation

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `apps/api/.env` and update `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL`.
3. **Seed an initial Admin account** (admin accounts cannot be self-registered):
   ```bash
   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=YourStrongPassword123 node apps/api/src/scripts/seedAdmin.js
   ```
4. **Run in development**:
   ```bash
   npm run dev
   ```
   - API: `http://localhost:5000`
   - Web: `http://localhost:5173`

---

## Testing, Linting, and Production Build

- **Run all tests (API + MongoDB integration & Frontend tests)**:
  ```bash
  npm test
  ```
- **Run ESLint across both workspaces**:
  ```bash
  npm run lint
  ```
- **Build frontend for production**:
  ```bash
  npm run build
  ```

---

## Production Deployment Notes

- Set `NODE_ENV=production`, a strong `JWT_SECRET`, and `CLIENT_URL` to your HTTPS frontend domain so secure cookies are enforced.
- In production, configure object storage (e.g., private S3/GCS bucket with signed URLs) instead of local disk `uploads/` for horizontal scaling.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` to enable password-reset emails.
