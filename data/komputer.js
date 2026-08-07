// =====================================================================
// data/komputer.js
// Modul ini bertugas sebagai "model" / tempat penyimpanan data komputer.
// Semua operasi CRUD (Create, Read, Update, Delete) terhadap data
// komputer dilakukan lewat fungsi-fungsi di file ini, supaya file
// routes/komputerRoutes.js tidak perlu tahu detail penyimpanan datanya.
//
// PENYIMPANAN: data disimpan di file "data/komputer.json" (bukan cuma
// di memory lagi). Jadi setiap kali ada Tambah/Edit/Hapus, perubahan
// langsung ditulis ke file itu -> data TIDAK hilang walau server
// dimatikan (Ctrl+C) lalu dijalankan lagi (node app.js).
//
// Kalau nanti mau upgrade ke database sungguhan (MySQL/MongoDB dsb),
// cukup ganti isi file ini saja -> routes/ dan public/ tidak perlu diubah.
// =====================================================================

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------
// LOKASI FILE DATA
// Kalau aplikasi dijalankan di Railway DAN sudah dipasang Volume, Railway
// otomatis menyediakan environment variable RAILWAY_VOLUME_MOUNT_PATH
// yang menunjuk ke folder penyimpanan permanen (tidak akan hilang saat
// redeploy/restart). Kalau variabel itu tidak ada (misalnya waktu
// development di komputer sendiri), data tetap disimpan di folder
// data/ seperti biasa.
// ---------------------------------------------------------------------
const DATA_DIR = process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname;
const FILE_DATA = path.join(DATA_DIR, 'komputer.json');

// Pastikan foldernya ada (jaga-jaga kalau mount path Volume-nya baru)
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Daftar status yang valid untuk kondisi komputer
const DAFTAR_STATUS = ['Sangat Lancar', 'Lancar', 'Agak Lambat', 'Lambat', 'Sangat Lambat', 'Rusak'];

// Menyamakan penulisan status agar tidak case-sensitive.
// Contoh: "lancar", "LANCAR", "Lancar" -> semua jadi "Lancar"
function normalisasiStatus(status) {
  if (!status || typeof status !== 'string') return status;
  const nilai = status.trim().toLowerCase();
  return DAFTAR_STATUS.find(s => s.toLowerCase() === nilai) || status;
}

// Data awal (contoh) — dipakai HANYA jika file komputer.json belum ada
// (misalnya saat pertama kali proyek ini dijalankan).
const dataAwal = [
  { id: 1, nama: 'PC-01', ruang: 'LAB Jarkom', ram: '8 GB',  cpu: 'Intel Core i5-6200 2.30GHz', status: 'Lancar' },
  { id: 2, nama: 'PC-02', ruang: 'LAB Jarkom', ram: '8 GB',  cpu: 'Intel i5-10400', status: 'Lancar' },
  { id: 3, nama: 'PC-03', ruang: 'LAB Jarkom', ram: '4 GB',  cpu: 'Intel i3-9100',  status: 'Rusak' },
  { id: 4, nama: 'PC-04', ruang: 'LAB Jarkom', ram: '16 GB', cpu: 'AMD Ryzen 5 5600', status: 'Lancar' },
  { id: 5, nama: 'PC-05', ruang: 'LAB Jarkom', ram: '8 GB',  cpu: 'Intel i5-10400', status: 'Lambat' },
  { id: 6, nama: 'PC-06', ruang: 'LAB Jarkom', ram: '4 GB',  cpu: 'Intel i3-9100',  status: 'Sangat Lambat' },
  { id: 7, nama: 'PC-07', ruang: 'LAB Jarkom', ram: '8 GB',  cpu: 'Intel i5-10400', status: 'Lancar' },
  { id: 8, nama: 'PC-08', ruang: 'LAB Jarkom', ram: '16 GB', cpu: 'AMD Ryzen 5 5600', status: 'Lancar' },
];

// ---------------------------------------------------------------------
// Muat data dari file komputer.json saat server pertama kali dijalankan.
// Kalau filenya belum ada (server baru pertama kali dijalankan),
// pakai dataAwal lalu langsung buat file-nya.
// ---------------------------------------------------------------------
function muatDataDariFile() {
  try {
    if (fs.existsSync(FILE_DATA)) {
      const isiFile = fs.readFileSync(FILE_DATA, 'utf-8');
      return JSON.parse(isiFile);
    }
  } catch (err) {
    console.error('⚠️  Gagal membaca data/komputer.json, memakai data awal. Detail:', err.message);
  }
  return dataAwal;
}

// ---------------------------------------------------------------------
// Simpan kondisi data saat ini ke file komputer.json.
// Dipanggil otomatis setiap habis ada Tambah / Edit / Hapus.
// ---------------------------------------------------------------------
function simpanDataKeFile() {
  try {
    fs.writeFileSync(FILE_DATA, JSON.stringify(daftarKomputer, null, 2), 'utf-8');
  } catch (err) {
    console.error('⚠️  Gagal menyimpan data ke data/komputer.json. Detail:', err.message);
  }
}

let daftarKomputer = muatDataDariFile();

// Migrasi data lama: kalau ada komputer yang belum punya field
// riwayatReparasi (data dari sebelum fitur ini dibuat), tambahkan
// array kosong supaya tidak error.
let adaMigrasi = false;
daftarKomputer.forEach(k => {
  if (!Array.isArray(k.riwayatReparasi)) {
    k.riwayatReparasi = [];
    adaMigrasi = true;
  }
});

// Kalau file komputer.json belum ada sama sekali, buat sekarang
// supaya sejak awal datanya sudah tersimpan permanen di file.
if (!fs.existsSync(FILE_DATA)) {
  simpanDataKeFile();
}

// Penghitung id berikutnya, dimulai dari id tertinggi + 1
let idBerikutnya = daftarKomputer.length
  ? Math.max(...daftarKomputer.map(k => k.id)) + 1
  : 1;

// Penghitung id untuk tiap entri riwayat reparasi (dipakai lintas semua
// komputer, supaya tetap unik walau riwayat ada di komputer berbeda)
let idRiwayatBerikutnya = 1;
daftarKomputer.forEach(k => {
  k.riwayatReparasi.forEach(r => {
    if (r.id >= idRiwayatBerikutnya) idRiwayatBerikutnya = r.id + 1;
  });
});

// Kalau tadi ada migrasi data lama, langsung simpan supaya file
// komputer.json ikut ter-update strukturnya
if (adaMigrasi) simpanDataKeFile();

// ---------------------------------------------------------------------
// READ — ambil semua data
// ---------------------------------------------------------------------
function getSemua() {
  return daftarKomputer;
}

// ---------------------------------------------------------------------
// READ — ambil satu data berdasarkan id
// ---------------------------------------------------------------------
function getById(id) {
  return daftarKomputer.find(k => k.id === id);
}

// ---------------------------------------------------------------------
// CREATE — tambah komputer baru, lalu simpan ke file
// ---------------------------------------------------------------------
function tambah({ nama, ruang, ram, cpu, status }) {
  const komputerBaru = {
    id: idBerikutnya++,
    nama,
    ruang,
    ram,
    cpu,
    status: normalisasiStatus(status),
    riwayatReparasi: [],
  };
  daftarKomputer.push(komputerBaru);
  simpanDataKeFile();
  return komputerBaru;
}

// ---------------------------------------------------------------------
// UPDATE — ubah data komputer (nama/ruang/ram/cpu/status), lalu simpan
// ke file. Field yang tidak dikirim (undefined) tidak akan diubah.
// ---------------------------------------------------------------------
function ubah(id, data) {
  const komputer = getById(id);
  if (!komputer) return null;

  if (data.nama !== undefined && data.nama !== '') komputer.nama = data.nama;
  if (data.ruang !== undefined && data.ruang !== '') komputer.ruang = data.ruang;
  if (data.ram !== undefined && data.ram !== '') komputer.ram = data.ram;
  if (data.cpu !== undefined && data.cpu !== '') komputer.cpu = data.cpu;
  if (data.status !== undefined && data.status !== '') {
    komputer.status = normalisasiStatus(data.status);
  }

  simpanDataKeFile();
  return komputer;
}

// ---------------------------------------------------------------------
// DELETE — hapus komputer berdasarkan id, lalu simpan ke file
// ---------------------------------------------------------------------
function hapus(id) {
  const index = daftarKomputer.findIndex(k => k.id === id);
  if (index === -1) return false;
  daftarKomputer.splice(index, 1);
  simpanDataKeFile();
  return true;
}

// ---------------------------------------------------------------------
// RIWAYAT REPARASI — history perbaikan per komputer.
// Tiap komputer bisa punya banyak catatan (tanggal + action/tindakan +
// hasil akhir), diurutkan dari yang paling baru saat ditampilkan di
// frontend.
// ---------------------------------------------------------------------

// CREATE — tambah 1 catatan riwayat reparasi ke komputer tertentu
function tambahRiwayat(idKomputer, { tanggal, action, hasilAkhir }) {
  const komputer = getById(idKomputer);
  if (!komputer) return null;

  const riwayatBaru = {
    id: idRiwayatBerikutnya++,
    tanggal,       // format "YYYY-MM-DD" (dari <input type="date">)
    action,        // tindakan/perbaikan yang dilakukan (teks bebas)
    hasilAkhir,    // hasil akhir setelah tindakan dilakukan (teks bebas)
    dicatatPada: new Date().toISOString(), // waktu catatan ini dibuat di sistem
  };
  komputer.riwayatReparasi.push(riwayatBaru);
  simpanDataKeFile();
  return riwayatBaru;
}

// DELETE — hapus 1 catatan riwayat reparasi (misal salah input)
function hapusRiwayat(idKomputer, idRiwayat) {
  const komputer = getById(idKomputer);
  if (!komputer) return false;

  const index = komputer.riwayatReparasi.findIndex(r => r.id === idRiwayat);
  if (index === -1) return false;

  komputer.riwayatReparasi.splice(index, 1);
  simpanDataKeFile();
  return true;
}

module.exports = {
  DAFTAR_STATUS,
  normalisasiStatus,
  getSemua,
  getById,
  tambah,
  ubah,
  hapus,
  tambahRiwayat,
  hapusRiwayat,
};
