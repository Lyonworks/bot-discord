# Bot Discord: AFK Voice + Log Join/Leave + Role Picker

Bot ini punya 3 fitur:

1. **Voice AFK** — join & standby terus di voice channel tertentu (auto reconnect).
2. **Log Join/Leave (channel terpisah)** — member masuk dicatat ke satu channel, member keluar dicatat ke channel lain. Masing-masing embed berisi username, ID, umur akun, tanggal join/leave, dan jumlah member.
3. **Role Picker** — panel embed berisi tombol-tombol role di channel tertentu. Member klik tombol untuk pilih (atau lepas) role sendiri.

## Cara Setup

### 1. Buat aplikasi bot
- https://discord.com/developers/applications → New Application
- Tab **Bot** → Reset Token → simpan tokennya
- Di tab **Bot**, scroll ke "Privileged Gateway Intents" → **aktifkan "Server Members Intent"** (WAJIB untuk fitur log join/leave)
- Undang bot lewat OAuth2 URL Generator:
  - Scope: `bot`
  - Permission minimal: **Connect**, **Speak**, **View Channel**, **Send Messages**, **Manage Roles**, **Embed Links**

> ⚠️ **Manage Roles**: role bot harus diposisikan **di atas** semua role yang ada di daftar `config/roles.js`, kalau tidak bot gagal assign role.

### 2. Ambil ID yang dibutuhkan
Aktifkan Developer Mode dulu (Settings → Advanced → Developer Mode), lalu klik kanan untuk copy ID:
- Server → `GUILD_ID`
- Voice channel target → `VOICE_CHANNEL_ID`
- Text channel untuk log member MASUK → `JOIN_LOG_CHANNEL_ID`
- Text channel untuk log member KELUAR → `LEAVE_LOG_CHANNEL_ID`
- Text channel untuk panel role picker → `ROLE_CHANNEL_ID`
- Tiap role yang mau dipakai di role picker → isi di `config/roles.js`

> Boleh diisi channel yang sama untuk join & leave kalau kamu tetap mau digabung — cukup pakai ID channel yang sama di kedua variabel.

### 3. Edit daftar role
Buka `config/roles.js`, ganti `ISI_ROLE_ID_1` dst dengan ID role asli, dan sesuaikan label/emoji.

### 4. Install dependencies
```bash
npm install
```

### 5. Isi konfigurasi
Copy `.env.example` jadi `.env`, lalu isi semua variabel.

### 6. Jalankan bot
```bash
npm start
```

## Cara Kerja

- Saat bot online, otomatis mengirim (atau memperbarui) panel "Pilih Role Kamu" di `ROLE_CHANNEL_ID`.
- Saat ada member baru join server → embed hijau dikirim ke `JOIN_LOG_CHANNEL_ID`, plus pesan ajakan pilih role dikirim ke `ROLE_CHANNEL_ID`.
- Saat member keluar/di-kick → embed merah dikirim ke `LEAVE_LOG_CHANNEL_ID` (termasuk role terakhir yang dipegang).
- Member klik tombol role → role langsung ditambah/dilepas, dengan balasan private (ephemeral) supaya channel tidak spam.

## Jalankan 24/7
```bash
npm install -g pm2
pm2 start index.js --name afk-bot
pm2 save
```

## Troubleshooting
- **Bot tidak log join/leave** → pastikan "Server Members Intent" sudah diaktifkan di Developer Portal DAN bot sudah di-reinvite/restart setelah diaktifkan.
- **Log campur di satu channel** → cek lagi `JOIN_LOG_CHANNEL_ID` dan `LEAVE_LOG_CHANNEL_ID` di `.env`, pastikan diisi dengan ID channel yang berbeda.
- **Klik tombol role gagal** → cek posisi role bot di Server Settings → Roles, harus di atas role yang mau di-assign.
- **Panel role picker dobel** → bot otomatis mendeteksi & mengedit panel lama berdasarkan judul embed "Pilih Role Kamu"; kalau masih dobel, hapus manual pesan lama di channel.
