// =====================================================================
// services/sheetSync.js
// Modul ini bertugas mengambil data dari Google Spreadsheet (lewat link
// ekspor CSV publik), lalu mencocokkan & menambahkan otomatis data baru
// yang belum ada ke daftar komputer.
//
// Bisa membaca dari LEBIH DARI SATU tab/sheet sekaligus (misal beda
// lab) — lihat DAFTAR_SHEET di bawah. Semua sheet memakai spreadsheet
// yang sama (SHEET_ID sama), tapi beda tab (GID beda).
//
// SYARAT PENTING: Spreadsheet harus dibagikan dengan akses
// "Siapa saja yang memiliki link -> Pelihat/Viewer", supaya link
// ekspor CSV-nya bisa diakses server tanpa login Google.
//
// Cara kerja singkat:
//   1. Ambil isi tiap sheet dalam format CSV lewat https.get()
//   2. Parse teks CSV jadi baris x kolom (parser buatan sendiri,
//      supaya tidak perlu install package tambahan)
//   3. Ambil kolom yang relevan (Nama Lab, Nomor PC, CPU, RAM, Kondisi)
//   4. Ubah tulisan status di spreadsheet ("lancar", "sangat Lemot",
//      dst) menjadi status baku yang dipakai web ini
//   5. Untuk tiap baris, kalau "Nomor PC"-nya belum ada di data ->
//      tambahkan otomatis. Kalau sudah ada -> data DIPERBARUI kalau
//      ada perubahan (ruang/ram/cpu/status), bukan cuma dilewati.
// =====================================================================

const https = require('https');
const komputerModel = require('../data/komputer');

// ---------------------------------------------------------------------
// KONFIGURASI SPREADSHEET
// Daftar semua tab/sheet yang mau disinkronkan. Tambah/hapus baris di
// sini kalau ada lab baru yang perlu ikut disinkron, atau ada yang
// perlu dihapus.
//   - sheetId : dari URL .../spreadsheets/d/<SHEET_ID>/edit...
//   - gid     : dari bagian akhir URL ...#gid=<GID> (beda tiap tab)
//   - label   : cuma buat penanda di log/hasil sinkron, bebas isinya
// ---------------------------------------------------------------------
const DAFTAR_SHEET = [
  {
    label: 'Cek PC Lab 201',
    sheetId: '1LipGaxVzEfPMY5jbrK5Os5c81-7MRBNWud1CwluPr7Q',
    gid: '1940597830',
  },
  {
    label: 'Cek PC Lab 216',
    sheetId: '1LipGaxVzEfPMY5jbrK5Os5c81-7MRBNWud1CwluPr7Q',
    gid: '169470925',
  },
];

// Baris pertama data ada di baris ke-4 spreadsheet (baris 1-3 adalah
// judul kolom / catatan). Di array (index dari 0), itu artinya index 3.
// Dipakai sama untuk semua sheet di DAFTAR_SHEET (asumsi semua tab
// pakai format form yang sama). Kalau ternyata ada tab dengan struktur
// beda, pindahkan pengaturan ini jadi per-item di DAFTAR_SHEET.
const BARIS_AWAL_DATA = 3;

// Nomor kolom (index dari 0, A=0, B=1, C=2, dst) sesuai urutan kolom
// di spreadsheet "Form Pengecekan PC LAB DTEI" — sama untuk semua tab
const KOLOM = {
  NAMA_LAB: 1,   // B
  NOMOR_PC: 2,   // C
  CPU: 3,        // D
  RAM: 5,        // F (Memory / RAM)
  KONDISI: 9,    // J
};

// ---------------------------------------------------------------------
// Ambil isi URL sebagai teks, dengan menangani redirect (Google kadang
// mengarahkan ulang permintaan sebelum mengirim file CSV-nya).
// ---------------------------------------------------------------------
function ambilTeksDariUrl(url, sisaRedirect = 5) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      // Ikuti redirect (301/302/303/307/308)
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && sisaRedirect > 0) {
        res.resume(); // buang body supaya koneksi tidak nyangkut
        return ambilTeksDariUrl(res.headers.location, sisaRedirect - 1).then(resolve, reject);
      }

      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Gagal mengambil spreadsheet, status HTTP ${res.statusCode}. Pastikan sharing spreadsheet sudah "Siapa saja yang memiliki link".`));
      }

      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve(data));
      res.on('error', reject);
    }).on('error', reject);
  });
}

// ---------------------------------------------------------------------
// Parser CSV sederhana (mendukung sel berisi koma & baris baru di
// dalam tanda kutip ganda, sesuai standar RFC 4180).
// Mengembalikan array baris, tiap baris berupa array kolom (string).
// ---------------------------------------------------------------------
function parseCSV(teks) {
  const baris = [];
  let barisSekarang = [];
  let sel = '';
  let didalamKutip = false;

  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    const cBerikutnya = teks[i + 1];

    if (didalamKutip) {
      if (c === '"' && cBerikutnya === '"') { sel += '"'; i++; }
      else if (c === '"') { didalamKutip = false; }
      else { sel += c; }
    } else {
      if (c === '"') { didalamKutip = true; }
      else if (c === ',') { barisSekarang.push(sel); sel = ''; }
      else if (c === '\r') { /* abaikan, ditangani lewat \n */ }
      else if (c === '\n') { barisSekarang.push(sel); sel = ''; baris.push(barisSekarang); barisSekarang = []; }
      else { sel += c; }
    }
  }
  // Tambahkan sel & baris terakhir kalau file tidak diakhiri baris baru
  if (sel !== '' || barisSekarang.length > 0) {
    barisSekarang.push(sel);
    baris.push(barisSekarang);
  }
  return baris;
}

// ---------------------------------------------------------------------
// Ubah tulisan "Kondisi" di spreadsheet (bebas & tidak baku) menjadi
// salah satu status resmi di komputerModel.DAFTAR_STATUS.
// Dicocokkan dengan potongan kata (substring), jadi tetap terbaca
// walau ada perbedaan huruf besar/kecil atau tambahan spasi.
// Mengembalikan null kalau tidak berhasil dikenali sama sekali.
// ---------------------------------------------------------------------
function normalisasiKondisiSheet(teks) {
  if (!teks) return null;
  const t = teks.toLowerCase().trim();

  if (t.includes('rusak')) return 'Rusak';
  if (t.includes('sangat') && (t.includes('lemot') || t.includes('lambat'))) return 'Sangat Lambat';
  if (t.includes('sangat') && t.includes('lancar')) return 'Sangat Lancar';
  if (t.includes('agak')) return 'Agak Lambat';
  if (t.includes('lemot') || t.includes('lambat')) return 'Lambat';
  if (t.includes('lancar')) return 'Lancar';

  return null;
}

// ---------------------------------------------------------------------
// Ambil & parse SATU sheet, lalu ubah tiap baris jadi objek komputer
// { nama, ruang, ram, cpu, status }. Baris yang datanya tidak lengkap
// (nomor PC atau kondisi kosong) dilewati.
// ---------------------------------------------------------------------
async function ambilDataDariSatuSheet(sheet) {
  const urlCSV = `https://docs.google.com/spreadsheets/d/${sheet.sheetId}/export?format=csv&gid=${sheet.gid}`;
  const teksCSV = await ambilTeksDariUrl(urlCSV);
  const semuaBaris = parseCSV(teksCSV);

  const hasil = [];
  for (let i = BARIS_AWAL_DATA; i < semuaBaris.length; i++) {
    const kolom = semuaBaris[i];
    if (!kolom) continue;

    const namaPC = (kolom[KOLOM.NOMOR_PC] || '').trim();
    const namaLab = (kolom[KOLOM.NAMA_LAB] || '').trim();
    const cpu = (kolom[KOLOM.CPU] || '').trim();
    const ram = (kolom[KOLOM.RAM] || '').trim();
    const kondisiMentah = (kolom[KOLOM.KONDISI] || '').trim();

    if (!namaPC || !kondisiMentah) continue; // baris kosong / tidak lengkap, lewati

    const status = normalisasiKondisiSheet(kondisiMentah);
    if (!status) continue; // tulisan status tidak dikenali, lewati supaya aman

    hasil.push({
      nama: namaPC,
      ruang: namaLab || '-',
      ram: ram || '-',
      cpu: cpu || '-',
      status,
    });
  }
  return hasil;
}

// ---------------------------------------------------------------------
// Ambil data dari SEMUA sheet di DAFTAR_SHEET, digabung jadi satu
// daftar. Kalau salah satu sheet gagal diambil (misal sharing-nya
// belum publik), sheet itu dilewati dan dicatat errornya — sheet lain
// yang berhasil tetap lanjut diproses, tidak ikut gagal semua.
// ---------------------------------------------------------------------
async function ambilDataDariSheet() {
  let hasilGabungan = [];
  const errorPerSheet = [];

  for (const sheet of DAFTAR_SHEET) {
    try {
      const dataSheet = await ambilDataDariSatuSheet(sheet);
      hasilGabungan = hasilGabungan.concat(dataSheet);
    } catch (err) {
      errorPerSheet.push(`${sheet.label}: ${err.message}`);
    }
  }

  return { data: hasilGabungan, errorPerSheet };
}

// ---------------------------------------------------------------------
// Menyimpan kapan sinkron (manual maupun otomatis) terakhir kali
// berhasil dijalankan, supaya frontend bisa menampilkannya walau
// halaman baru saja di-refresh (pesan sinkron biasa hilang saat reload,
// tapi waktu ini tetap tersimpan selama server menyala).
// ---------------------------------------------------------------------
let waktuSinkronTerakhir = null;

function getWaktuSinkronTerakhir() {
  return waktuSinkronTerakhir;
}

// ---------------------------------------------------------------------
// FUNGSI UTAMA — sinkronkan data dari SEMUA sheet di DAFTAR_SHEET ke
// daftar komputer.
//   - "Nomor PC" yang BELUM ada di data web -> ditambahkan (seperti dulu).
//   - "Nomor PC" yang SUDAH ada -> datanya DIPERBARUI (ruang/ram/cpu/
//     status) kalau ada perubahan di spreadsheet dibanding data di web.
//     Ini supaya kalau kondisi PC berubah (misal "lancar" -> "rusak")
//     di spreadsheet, web ikut ter-update otomatis, bukan cuma nambah
//     data baru saja.
// Mengembalikan ringkasan hasil sinkronisasi.
// ---------------------------------------------------------------------
async function sinkronkanDariSheet() {
  const { data: dataSheet, errorPerSheet } = await ambilDataDariSheet();

  // Kalau SEMUA sheet gagal diambil (bukan cuma sebagian), anggap
  // sinkron gagal total supaya pesan error-nya jelas ke pengguna
  if (dataSheet.length === 0 && errorPerSheet.length === DAFTAR_SHEET.length) {
    throw new Error(errorPerSheet.join(' | '));
  }

  const dataSekarang = komputerModel.getSemua();
  const petaDataSekarang = new Map(
    dataSekarang.map(k => [k.nama.trim().toLowerCase(), k])
  );

  let ditambahkan = 0;
  let diperbarui = 0;
  let tidakBerubah = 0;
  const namaBaru = [];
  const namaDiperbarui = [];

  for (const item of dataSheet) {
    const kunci = item.nama.toLowerCase();
    const dataLama = petaDataSekarang.get(kunci);

    if (!dataLama) {
      // Belum ada -> tambahkan sebagai data baru
      const komputerBaru = komputerModel.tambah(item);
      petaDataSekarang.set(kunci, komputerBaru); // supaya baris dobel DALAM sheet itu sendiri juga tidak ganda
      namaBaru.push(item.nama);
      ditambahkan++;
      continue;
    }

    // Sudah ada -> cek apakah datanya berubah dibanding spreadsheet
    const adaPerubahan =
      dataLama.ruang !== item.ruang ||
      dataLama.ram !== item.ram ||
      dataLama.cpu !== item.cpu ||
      dataLama.status !== item.status;

    if (adaPerubahan) {
      komputerModel.ubah(dataLama.id, item);
      namaDiperbarui.push(item.nama);
      diperbarui++;
    } else {
      tidakBerubah++;
    }
  }

  waktuSinkronTerakhir = new Date().toISOString();

  return {
    dibacaDariSheet: dataSheet.length,
    ditambahkan,
    diperbarui,
    tidakBerubah,
    namaBaru,
    namaDiperbarui,
    errorPerSheet, // kalau sebagian sheet gagal tapi tidak semua, tetap dilaporkan di sini
    waktu: waktuSinkronTerakhir,
  };
}

module.exports = { sinkronkanDariSheet, getWaktuSinkronTerakhir };