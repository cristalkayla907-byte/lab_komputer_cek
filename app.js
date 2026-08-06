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

const app = express();

// PORT dibuat fleksibel:
// - Saat dijalankan di komputer sendiri (lokal) -> tetap pakai 3000
// - Saat di-hosting online (Render/Railway/Replit dsb) -> otomatis
//   memakai PORT yang ditentukan oleh layanan hosting tersebut lewat
//   "process.env.PORT". Ini WAJIB untuk deploy online, jangan dihapus.
const PORT = process.env.PORT || 3000;

// Supaya Express bisa membaca body request berformat JSON (dari form)
app.use(express.json());

// Sajikan semua file di folder "public" sebagai file statis
// (index.html, style.css, script.js otomatis bisa diakses browser)
app.use(express.static(path.join(__dirname, 'public')));

// Semua endpoint terkait data komputer diarahkan ke routes/komputerRoutes.js
// Contoh hasil akhirnya: GET/POST /api/komputer, PUT/DELETE /api/komputer/:id
app.use('/api/komputer', komputerRoutes);

app.listen(PORT, () => {
  console.log('✅ Server berjalan di port ' + PORT);
  console.log('   (Kalau ini di komputer sendiri, buka: http://localhost:' + PORT + ')');
});
