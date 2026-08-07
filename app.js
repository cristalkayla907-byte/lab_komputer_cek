// =====================================================================
// app.js
// Proyek: Cek Kondisi Komputer Lab
//
// File ini adalah TITIK MASUK (entry point) aplikasi. Tugasnya cuma
// menyiapkan server Express dan menyambungkan modul-modul lain:
//   - public/           -> tampilan web (HTML, CSS, JS) disajikan
//                           sebagai file statis oleh Express
//   - routes/           -> pengaturan endpoint API
//   - data/             -> penyimpanan & logika data komputer
//
// Struktur folder:
//   app.js
//   data/komputer.js          <- model data + fungsi CRUD
//   routes/komputerRoutes.js  <- endpoint /api/komputer
//   public/index.html         <- halaman web
//   public/style.css          <- tampilan (CSS)
//   public/script.js          <- interaksi tombol Tambah/Edit/Hapus
// =====================================================================

const express = require('express');
const path = require('path');
const komputerRoutes = require('./routes/komputerRoutes');
const { sinkronkanDariSheet } = require('./services/sheetSync');

const app = express();
// PENTING untuk hosting online (Railway, Render, dll): platform-platform
// ini menentukan port secara dinamis lewat environment variable PORT.
// Kalau di-hardcode ke angka tetap (misal 3000), aplikasi TIDAK akan
// bisa diakses sama sekali di Railway walau proses "berjalan".
const PORT = process.env.PORT || 3000;

// Supaya Express bisa membaca body request berformat JSON (dari form)
app.use(express.json());

// Sajikan semua file di folder "public" sebagai file statis
// (index.html, style.css, script.js otomatis bisa diakses browser)
app.use(express.static(path.join(__dirname, 'public')));

// Semua endpoint terkait data komputer diarahkan ke routes/komputerRoutes.js
// Contoh hasil akhirnya: GET/POST /api/komputer, PUT/DELETE /api/komputer/:id
app.use('/api/komputer', komputerRoutes);

// ---------------------------------------------------------------------
// SINKRON OTOMATIS DARI GOOGLE SPREADSHEET
// Selain lewat tombol manual di halaman web, server juga otomatis
// mengecek spreadsheet secara berkala supaya data baru yang ditambah
// orang lain lewat spreadsheet ikut masuk tanpa perlu diklik.
// ---------------------------------------------------------------------
const INTERVAL_SINKRON_SHEET = 2 * 60 * 1000; // setiap 2 menit

async function jalankanSinkronOtomatis() {
  try {
    const ringkasan = await sinkronkanDariSheet();
    if (ringkasan.ditambahkan > 0) {
      console.log(`🔄 Sinkron spreadsheet: ${ringkasan.ditambahkan} data baru ditambahkan (${ringkasan.namaBaru.join(', ')})`);
    }
    if (ringkasan.diperbarui > 0) {
      console.log(`🔄 Sinkron spreadsheet: ${ringkasan.diperbarui} data diperbarui (${ringkasan.namaDiperbarui.join(', ')})`);
    }
  } catch (err) {
    console.error('⚠️  Sinkron otomatis dari spreadsheet gagal:', err.message);
  }
}

app.listen(PORT, () => {
  console.log('✅ Server berjalan di http://localhost:' + PORT);
  jalankanSinkronOtomatis(); // jalankan sekali saat server baru menyala
  setInterval(jalankanSinkronOtomatis, INTERVAL_SINKRON_SHEET);
});