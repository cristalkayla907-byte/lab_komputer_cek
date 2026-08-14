// =====================================================================
// routes/komputerRoutes.js
// Semua endpoint API yang berhubungan dengan data komputer ada di sini:
//   GET    /api/komputer        -> ambil semua data
//   POST   /api/komputer        -> tambah data baru        (CREATE)
//   PUT    /api/komputer/:id    -> ubah data (termasuk status) (UPDATE)
//   DELETE /api/komputer/:id    -> hapus data               (DELETE)
//
// File ini hanya mengurus "lalu lintas" request/response.
// Logika penyimpanan datanya ada di data/komputer.js.
// =====================================================================

const express = require('express');
const router = express.Router();
const komputerModel = require('../data/komputer');
const { sinkronkanDariSheet, getWaktuSinkronTerakhir } = require('../services/sheetSync');

// ---------------------------------------------------------------------
// POST /api/komputer/sinkron-sheet -> ambil data dari Google Spreadsheet
// (bisa lebih dari 1 sheet/lab sekaligus, lihat DAFTAR_SHEET):
//   - data baru (Nomor PC belum ada)  -> ditambahkan
//   - data lama yang kondisinya berubah di spreadsheet -> diperbarui
// ---------------------------------------------------------------------
router.post('/sinkron-sheet', async (req, res) => {
  try {
    const ringkasan = await sinkronkanDariSheet();

    const bagianPesan = [];
    if (ringkasan.ditambahkan > 0) bagianPesan.push(`${ringkasan.ditambahkan} data baru ditambahkan`);
    if (ringkasan.diperbarui > 0) bagianPesan.push(`${ringkasan.diperbarui} data diperbarui`);

    let pesan = bagianPesan.length > 0
      ? `Sinkron berhasil: ${bagianPesan.join(', ')}.`
      : 'Sinkron selesai, tidak ada perubahan (semua data sudah sesuai).';

    // Kalau sebagian sheet gagal diambil (tapi tidak semua), tetap
    // lanjutkan sinkron dari sheet yang berhasil, tapi kasih tahu juga
    // sheet mana yang bermasalah supaya tidak membingungkan
    if (ringkasan.errorPerSheet && ringkasan.errorPerSheet.length > 0) {
      pesan += ` (Peringatan: gagal ambil dari ${ringkasan.errorPerSheet.join('; ')})`;
    }

    res.json({ pesan, ...ringkasan });
  } catch (err) {
    console.error('⚠️  Gagal sinkron dari spreadsheet:', err.message);
    res.status(500).json({ pesan: 'Gagal mengambil data dari spreadsheet: ' + err.message });
  }
});

// ---------------------------------------------------------------------
// GET /api/komputer/sinkron-sheet/terakhir -> waktu sinkron (manual
// maupun otomatis) yang paling terakhir berhasil dijalankan. Dipakai
// frontend supaya info "terakhir sinkron" tetap ada walau halaman
// baru saja di-refresh (bukan cuma pesan sekali tampil yang hilang).
// ---------------------------------------------------------------------
router.get('/sinkron-sheet/terakhir', (req, res) => {
  res.json({ waktu: getWaktuSinkronTerakhir() });
});

// ---------------------------------------------------------------------
// GET /api/komputer -> ambil semua data komputer
// ---------------------------------------------------------------------
router.get('/', (req, res) => {
  res.json(komputerModel.getSemua());
});

// ---------------------------------------------------------------------
// POST /api/komputer -> tambah komputer baru (CREATE)
// Body yang diharapkan: { nama, ruang, ram, cpu, status }
// ---------------------------------------------------------------------
router.post('/', (req, res) => {
  const { nama, ruang, ram, cpu, status } = req.body;

  if (!nama || !ruang || !ram || !cpu || !status) {
    return res.status(400).json({ pesan: 'Semua field (Nama, Ruang, RAM, CPU, Status) wajib diisi' });
  }

  const statusValid = komputerModel.normalisasiStatus(status);
  if (!komputerModel.DAFTAR_STATUS.includes(statusValid)) {
    return res.status(400).json({
      pesan: `Status tidak valid. Pilih salah satu: ${komputerModel.DAFTAR_STATUS.join(', ')}`,
    });
  }

  const komputerBaru = komputerModel.tambah({ nama, ruang, ram, cpu, status: statusValid });
  res.status(201).json(komputerBaru);
});

// ---------------------------------------------------------------------
// PUT /api/komputer/:id -> ubah data komputer, termasuk status (UPDATE)
// Body boleh berisi sebagian field saja, contoh hanya { status: 'Rusak' }
// untuk mengubah status, atau semua field untuk edit lengkap.
// ---------------------------------------------------------------------
router.put('/:id', (req, res) => {
  const id = parseInt(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ pesan: 'ID tidak valid' });
  }

  const { nama, ruang, ram, cpu, status } = req.body;

  if (status !== undefined) {
    const statusValid = komputerModel.normalisasiStatus(status);
    if (!komputerModel.DAFTAR_STATUS.includes(statusValid)) {
      return res.status(400).json({
        pesan: `Status tidak valid. Pilih salah satu: ${komputerModel.DAFTAR_STATUS.join(', ')}`,
      });
    }
  }

  const hasil = komputerModel.ubah(id, { nama, ruang, ram, cpu, status });
  if (!hasil) {
    return res.status(404).json({ pesan: 'Komputer tidak ditemukan' });
  }

  res.json(hasil);
});

// ---------------------------------------------------------------------
// DELETE /api/komputer/:id -> hapus data komputer (DELETE)
// ---------------------------------------------------------------------
router.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ pesan: 'ID tidak valid' });
  }

  const berhasil = komputerModel.hapus(id);
  if (!berhasil) {
    return res.status(404).json({ pesan: 'Komputer tidak ditemukan' });
  }

  res.json({ pesan: 'Data komputer berhasil dihapus' });
});

// ---------------------------------------------------------------------
// POST /api/komputer/:id/riwayat -> tambah 1 catatan riwayat reparasi
// untuk komputer tertentu.
// Body yang diharapkan: { tanggal, hasilAkhir }
// ---------------------------------------------------------------------
router.post('/:id/riwayat', (req, res) => {
  const id = parseInt(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ pesan: 'ID tidak valid' });
  }

  const { tanggal, action, hasilAkhir } = req.body;
  if (!tanggal || !action || !hasilAkhir) {
    return res.status(400).json({ pesan: 'Tanggal Reparasi, Action, dan Hasil Akhir wajib diisi' });
  }

  if (!komputerModel.getById(id)) {
    return res.status(404).json({ pesan: 'Komputer tidak ditemukan' });
  }

  const riwayatBaru = komputerModel.tambahRiwayat(id, { tanggal, action, hasilAkhir });
  res.status(201).json(riwayatBaru);
});

// ---------------------------------------------------------------------
// DELETE /api/komputer/:id/riwayat/:idRiwayat -> hapus 1 catatan
// riwayat reparasi (misal salah input)
// ---------------------------------------------------------------------
router.delete('/:id/riwayat/:idRiwayat', (req, res) => {
  const id = parseInt(req.params.id);
  const idRiwayat = parseInt(req.params.idRiwayat);
  if (Number.isNaN(id) || Number.isNaN(idRiwayat)) {
    return res.status(400).json({ pesan: 'ID tidak valid' });
  }

  const berhasil = komputerModel.hapusRiwayat(id, idRiwayat);
  if (!berhasil) {
    return res.status(404).json({ pesan: 'Catatan riwayat tidak ditemukan' });
  }

  res.json({ pesan: 'Catatan riwayat berhasil dihapus' });
});

module.exports = router;