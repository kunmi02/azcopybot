# Apartment booking page

A single-page listing with your photos, embedded Google Drive video tour, and a booking request form (email or WhatsApp).

## Preview locally

```bash
cd apartment-booking
python3 -m http.server 8080
```

Open [http://localhost:8080](http://localhost:8080).

## Customize

Edit the `CONFIG` object at the bottom of `index.html`:

- `location` — neighborhood or city shown on the page
- `pricePerNight` — set to `0` for “Price on request”
- `hostEmail` — opens the user’s mail client with a pre-filled request
- `hostWhatsApp` — e.g. `"+2348012345678"` to open WhatsApp instead (digits used for the link)
- `maxGuests`, `currency`, `currencySymbol`

Add more photos under `images/` and update the gallery in `index.html`.

## Video

The tour uses your Google Drive link:

https://drive.google.com/file/d/1biBRZTTWV9boq1jDE543EntAwwtJDvS_/view

The file must stay shared as “Anyone with the link” for the embed to work.

## Deploy

Upload the `apartment-booking` folder to any static host (Netlify, Cloudflare Pages, GitHub Pages, etc.), or drag the folder into Netlify Drop.