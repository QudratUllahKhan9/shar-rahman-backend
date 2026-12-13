# Certificate Management Dashboard

React + Vite dashboard with a Node/Express backend that manages training-center certificates:
editable fields, live certificate preview (3 neutral templates), QR verification code in a
fixed position, and on **Generate** it stores the QR + PDF on Cloudinary and saves the record
(with both URLs) in MongoDB. A public `/verify/:id` page is what the QR points to.

> NOTE: This project intentionally does **not** clone any official issuer's certificate
> (no Saudi Heart Association / AHA logos, seals or signatures). The template matches the
> general layout (red swoosh, title, name, course, dates, two signatures, center seal,
> QR bottom-right) using **your own branding images** — drop them in `server/branding/`.

## Structure
```
cert-dashboard/
├── server/          # Express + MongoDB + Cloudinary + QR + PDF (pdfkit — no browser needed)
│   ├── server.js
│   ├── models/Certificate.js
│   ├── routes/certificates.js
│   ├── utils/generatePdf.js
│   └── .env
└── client/          # React (Vite) dashboard
    └── src/
        ├── App.jsx
        ├── pages/VerifyPage.jsx
        └── components/ (form, live preview, 3 templates, table)
```

## 1. Backend setup
```bash
cd server
npm install
npm start                # API on http://localhost:5000
```
No Chrome / browser install needed — PDF is generated with pure-JS `pdfkit`.

### Environment variables (server/.env)
Already included as `server/.env` with your MongoDB Atlas + Cloudinary values.
`APP_URL` = the dashboard URL — the QR code points to `${APP_URL}/verify/<recordId>`.

> ⚠ Security: your MongoDB password and Cloudinary secret were pasted in chat —
> rotate them in MongoDB Atlas / Cloudinary console and update `server/.env`.

## 2. Frontend setup
```bash
cd client
npm install
npm run dev      # dashboard on https://shar-rahman-deasboard.vercel.app/
```
Optional: `VITE_API_URL` in `client/.env` if the API is not on `http://localhost:5000`.

## 3. Usage
1. Fill the form: holder name, course, training center, valid-from, expiry, status, eCertificate ID.
2. Pick a template from the dropdown — preview updates live (same layout as the PDF; QR fixed bottom-right).
3. Put your own images in `server/branding/`: `logo1.png`, `logo2.png`, `seal.png`, `sign1.png`, `sign2.png`
   — they appear automatically in the generated PDF at the correct positions.
4. Click **Generate** → QR + PDF upload to Cloudinary, and the record + URLs are saved in MongoDB.
4. Saved certificates are listed in the table with their Cloudinary QR and PDF links.
5. Scanning the QR opens `/verify/<id>` showing holder, course, dates and status.
