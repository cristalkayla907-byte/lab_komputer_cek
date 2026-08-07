// =====================================================================
// public/script.js
// Logika di sisi browser (frontend):
//   - Mengambil data dari server (GET /api/komputer) tiap 5 detik
//   - Menampilkan data ke dalam tabel + ringkasan status
//   - Menangani form Tambah data (CREATE)
//   - Menangani tombol Edit + modal Edit (UPDATE)
//   - Menangani tombol Hapus (DELETE)
// =====================================================================

const DAFTAR_STATUS = ['Sangat Lancar', 'Lancar', 'Agak Lambat', 'Lambat', 'Sangat Lambat', 'Rusak'];
// Status yang perlu langsung "kelihatan" di tabel karena butuh perhatian/tindakan
const STATUS_PERLU_PERHATIAN = ['Rusak', 'Sangat Lambat'];
const JUMLAH_PER_HALAMAN = 10;
let halamanSekarang = 1;

let dataTerkini = []; // menyimpan data terakhir yang diambil dari server

// ---------------------------------------------------------------------
// STATE PENCARIAN, FILTER & SORTIR TABEL
// ---------------------------------------------------------------------
let kataKunciCari = '';
let filterRuangAktif = '';
let filterStatusAktif = '';
let kolomSortir = null;   // null = urutan asli (sesuai id)
let arahSortir = 'asc';   // 'asc' atau 'desc'

// ---------------------------------------------------------------------
// Helper kecil
// ---------------------------------------------------------------------
function kelasStatus(status) {
  return 'status-' + String(status).toLowerCase().replace(/ /g, '-');
}

function isiPilihanStatus(elemenSelect, statusTerpilih) {
  elemenSelect.innerHTML = DAFTAR_STATUS.map(s =>
    `<option value="${s}" ${s === statusTerpilih ? 'selected' : ''}>${s}</option>`
  ).join('');
}

// Ambil angka pertama dari teks RAM (misal "16 GB" -> 16), supaya bisa
// diurutkan berdasarkan besarnya, bukan urutan huruf ("16" < "4" secara teks).
function angkaDariRam(teksRam) {
  const cocok = String(teksRam).match(/[\d.]+/);
  return cocok ? parseFloat(cocok[0]) : 0;
}

// ---------------------------------------------------------------------
// Isi ulang pilihan dropdown "Filter Ruang" berdasarkan ruang-ruang yang
// benar-benar ada di data saat ini (supaya otomatis nambah sendiri kalau
// ada lab baru, tanpa perlu diedit manual).
// ---------------------------------------------------------------------
function perbaruiPilihanFilterRuang(data) {
  const select = document.getElementById('filterRuang');
  const ruangSekarangDipilih = select.value;

  const daftarRuang = [...new Set(data.map(k => k.ruang))].sort((a, b) => a.localeCompare(b));

  select.innerHTML = '<option value="">Semua Ruang</option>' +
    daftarRuang.map(r => `<option value="${r}">${r}</option>`).join('');

  // Pertahankan pilihan sebelumnya kalau opsinya masih ada
  if (daftarRuang.includes(ruangSekarangDipilih)) {
    select.value = ruangSekarangDipilih;
  }
}

function perbaruiPilihanFilterStatus() {
  const select = document.getElementById('filterStatus');
  if (select.options.length > 1) return; // hanya diisi sekali, statusnya tetap (tidak dinamis)
  select.innerHTML += DAFTAR_STATUS.map(s => `<option value="${s}">${s}</option>`).join('');
}

// ---------------------------------------------------------------------
// Terapkan pencarian + filter + sortir ke data, mengembalikan array
// baru (tidak mengubah dataTerkini asli).
// ---------------------------------------------------------------------
function dataSetelahFilterDanSortir() {
  let hasil = [...dataTerkini];

  if (kataKunciCari.trim() !== '') {
    const kunci = kataKunciCari.trim().toLowerCase();
    hasil = hasil.filter(k => k.nama.toLowerCase().includes(kunci));
  }

  if (filterRuangAktif !== '') {
    hasil = hasil.filter(k => k.ruang === filterRuangAktif);
  }

  if (filterStatusAktif !== '') {
    hasil = hasil.filter(k => k.status === filterStatusAktif);
  }

  if (kolomSortir) {
    const arah = arahSortir === 'asc' ? 1 : -1;
    hasil.sort((a, b) => {
      let nilaiA, nilaiB;
      if (kolomSortir === 'ram') {
        nilaiA = angkaDariRam(a.ram);
        nilaiB = angkaDariRam(b.ram);
      } else if (kolomSortir === 'status') {
        // urutkan berdasar tingkat "keparahan" status, bukan abjad,
        // supaya "Rusak"/"Sangat Lambat" bisa dikelompokkan secara berarti
        nilaiA = DAFTAR_STATUS.indexOf(a.status);
        nilaiB = DAFTAR_STATUS.indexOf(b.status);
      } else {
        nilaiA = String(a[kolomSortir]).toLowerCase();
        nilaiB = String(b[kolomSortir]).toLowerCase();
      }
      if (nilaiA < nilaiB) return -1 * arah;
      if (nilaiA > nilaiB) return 1 * arah;
      return 0;
    });
  }

  return hasil;
}

function perbaruiIkonSortir() {
  document.querySelectorAll('.th-sortir').forEach(th => {
    const ikon = th.querySelector('.ikon-sortir');
    if (th.dataset.sort === kolomSortir) {
      ikon.textContent = arahSortir === 'asc' ? '▲' : '▼';
      th.classList.add('aktif-sortir');
    } else {
      ikon.textContent = '';
      th.classList.remove('aktif-sortir');
    }
  });
}

function urutkanKolom(kolom) {
  if (kolomSortir === kolom) {
    arahSortir = arahSortir === 'asc' ? 'desc' : 'asc';
  } else {
    kolomSortir = kolom;
    arahSortir = 'asc';
  }
  perbaruiIkonSortir();
  renderTabel();
}

// ---------------------------------------------------------------------
// READ — ambil data dari server lalu render ulang tampilan
// ---------------------------------------------------------------------
async function ambilData() {
  const res = await fetch('/api/komputer');
  dataTerkini = await res.json();
  renderRingkasan(dataTerkini);
  perbaruiPilihanFilterRuang(dataTerkini);
  renderTabel();
  document.getElementById('waktuUpdate').textContent = new Date().toLocaleTimeString('id-ID');
}

function renderRingkasan(data) {
  document.getElementById('jumlahTotal').textContent = data.length;
  document.getElementById('jumlah-sangat-lancar').textContent = data.filter(k => k.status === 'Sangat Lancar').length;
  document.getElementById('jumlah-lancar').textContent = data.filter(k => k.status === 'Lancar').length;
  document.getElementById('jumlah-agak-lambat').textContent = data.filter(k => k.status === 'Agak Lambat').length;
  document.getElementById('jumlah-lambat').textContent = data.filter(k => k.status === 'Lambat').length;
  document.getElementById('jumlah-sangat-lambat').textContent = data.filter(k => k.status === 'Sangat Lambat').length;
  document.getElementById('jumlah-rusak').textContent = data.filter(k => k.status === 'Rusak').length;
}

function renderTabel() {
  const tbody = document.getElementById('isiTabel');
  const infoHasilFilter = document.getElementById('infoHasilFilter');
  const data = dataSetelahFilterDanSortir();
  const sedangDifilter = kataKunciCari.trim() !== '' || filterRuangAktif !== '' || filterStatusAktif !== '';

  infoHasilFilter.textContent = sedangDifilter
    ? `Menampilkan ${data.length} dari ${dataTerkini.length} komputer sesuai pencarian/filter`
    : '';

  if (data.length === 0) {
    const pesanKosong = sedangDifilter
      ? 'Tidak ada komputer yang cocok dengan pencarian/filter ini'
      : 'Belum ada data komputer';
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#9ca3af; padding: 24px;">${pesanKosong}</td></tr>`;
    renderPaginasi(0);
    return;
  }

  // Pastikan halamanSekarang tidak melebihi jumlah halaman yang tersedia
  // (misalnya karena data berkurang setelah dihapus/difilter, atau saat refresh otomatis)
  const totalHalaman = Math.max(1, Math.ceil(data.length / JUMLAH_PER_HALAMAN));
  if (halamanSekarang > totalHalaman) halamanSekarang = totalHalaman;

  const mulai = (halamanSekarang - 1) * JUMLAH_PER_HALAMAN;
  const dataHalamanIni = data.slice(mulai, mulai + JUMLAH_PER_HALAMAN);

  tbody.innerHTML = dataHalamanIni.map(k => {
    const jumlahRiwayat = (k.riwayatReparasi || []).length;
    const perluPerhatian = STATUS_PERLU_PERHATIAN.includes(k.status);

    return `
    <tr class="${perluPerhatian ? 'baris-perhatian' : ''}">
      <td data-label="Nama">${k.nama}</td>
      <td data-label="Ruang">${k.ruang}</td>
      <td data-label="RAM">${k.ram}</td>
      <td data-label="CPU">${k.cpu}</td>
      <td data-label="Status"><span class="status ${kelasStatus(k.status)}">${k.status}</span></td>
      <td data-label="Riwayat">
        <button class="badge-riwayat-tabel ${jumlahRiwayat > 0 ? 'ada-riwayat' : ''}" onclick="bukaModalRiwayat(${k.id})" title="Lihat riwayat reparasi PC ini">
          🛠️ ${jumlahRiwayat}
        </button>
      </td>
      <td data-label="Aksi">
        <div class="aksi-tabel">
          <button class="btn-aksi btn-riwayat" onclick="bukaModalRiwayat(${k.id})" title="Tambah / lihat riwayat reparasi PC ini">+ Laporan</button>
          <button class="btn-aksi btn-edit" onclick="bukaModalEdit(${k.id})">Edit</button>
          <button class="btn-aksi btn-hapus" onclick="hapusData(${k.id})">Hapus</button>
        </div>
      </td>
    </tr>
  `;
  }).join('');

  renderPaginasi(data.length);
}

// ---------------------------------------------------------------------
// PAGINASI — atur tombol Sebelumnya/Selanjutnya + info halaman
// ---------------------------------------------------------------------
function renderPaginasi(totalData) {
  const info = document.getElementById('infoHalaman');
  const tombolSebelumnya = document.getElementById('tombolSebelumnya');
  const tombolSelanjutnya = document.getElementById('tombolSelanjutnya');
  const totalHalaman = Math.max(1, Math.ceil(totalData / JUMLAH_PER_HALAMAN));

  info.textContent = `Halaman ${halamanSekarang} dari ${totalHalaman} (${totalData} data)`;
  tombolSebelumnya.disabled = halamanSekarang <= 1;
  tombolSelanjutnya.disabled = halamanSekarang >= totalHalaman;
}

function halamanSebelumnya() {
  if (halamanSekarang <= 1) return;
  halamanSekarang--;
  renderTabel();
}

function halamanSelanjutnya() {
  const totalHalaman = Math.max(1, Math.ceil(dataTerkini.length / JUMLAH_PER_HALAMAN));
  if (halamanSekarang >= totalHalaman) return;
  halamanSekarang++;
  renderTabel();
}

// ---------------------------------------------------------------------
// CREATE — kirim data form tambah ke server
// ---------------------------------------------------------------------
async function tambahData(event) {
  event.preventDefault();
  const form = event.target;

  const data = {
    nama: form.nama.value.trim(),
    ruang: form.ruang.value.trim(),
    ram: form.ram.value.trim(),
    cpu: form.cpu.value.trim(),
    status: form.status.value,
  };

  const res = await fetch('/api/komputer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ pesan: 'Gagal menambahkan komputer' }));
    alert(error.pesan || 'Gagal menambahkan komputer');
    return;
  }

  form.reset();
  isiPilihanStatus(document.getElementById('statusTambah'), DAFTAR_STATUS[0]);
  await ambilData();
}

// ---------------------------------------------------------------------
// UPDATE — buka modal edit, isi form dengan data yang dipilih
// ---------------------------------------------------------------------
function bukaModalEdit(id) {
  const komputer = dataTerkini.find(k => k.id === id);
  if (!komputer) return;

  const form = document.getElementById('formEdit');
  form.id.value = komputer.id;
  form.nama.value = komputer.nama;
  form.ruang.value = komputer.ruang;
  form.ram.value = komputer.ram;
  form.cpu.value = komputer.cpu;
  isiPilihanStatus(document.getElementById('statusEdit'), komputer.status);

  document.getElementById('overlayEdit').classList.add('tampil');
}

function tutupModalEdit() {
  document.getElementById('overlayEdit').classList.remove('tampil');
}

async function simpanEdit(event) {
  event.preventDefault();
  const form = event.target;
  const id = form.id.value;

  const data = {
    nama: form.nama.value.trim(),
    ruang: form.ruang.value.trim(),
    ram: form.ram.value.trim(),
    cpu: form.cpu.value.trim(),
    status: form.status.value,
  };

  const res = await fetch('/api/komputer/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ pesan: 'Gagal menyimpan perubahan' }));
    alert(error.pesan || 'Gagal menyimpan perubahan');
    return;
  }

  tutupModalEdit();
  await ambilData();
}

// ---------------------------------------------------------------------
// DELETE — hapus data setelah dikonfirmasi
// ---------------------------------------------------------------------
async function hapusData(id) {
  const komputer = dataTerkini.find(k => k.id === id);
  const nama = komputer ? komputer.nama : 'komputer ini';

  const yakin = confirm(`Yakin ingin menghapus data ${nama}? Data yang dihapus tidak bisa dikembalikan.`);
  if (!yakin) return;

  const res = await fetch('/api/komputer/' + id, { method: 'DELETE' });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ pesan: 'Gagal menghapus data' }));
    alert(error.pesan || 'Gagal menghapus data');
    return;
  }

  await ambilData();
}

// ---------------------------------------------------------------------
// RIWAYAT REPARASI — buka modal, tampilkan histori, tambah/hapus catatan
// ---------------------------------------------------------------------
const JUMLAH_RIWAYAT_AWAL = 4;   // jumlah laporan yang tampil pertama kali dibuka
const TAMBAHAN_RIWAYAT_PER_KLIK = 4; // nambah berapa laporan tiap klik "muat lebih"
let jumlahRiwayatTampil = JUMLAH_RIWAYAT_AWAL;

function bukaModalRiwayat(id) {
  const komputer = dataTerkini.find(k => k.id === id);
  if (!komputer) return;

  document.getElementById('namaPCRiwayat').textContent = `${komputer.nama} (${komputer.ruang})`;

  const form = document.getElementById('formRiwayat');
  form.reset();
  form.idKomputer.value = komputer.id;

  // Form tambah laporan selalu mulai dalam keadaan tertutup tiap buka modal
  const formBody = document.getElementById('formBodyRiwayat');
  const tombolToggle = document.getElementById('tombolToggleFormRiwayat');
  formBody.classList.remove('tampil');
  tombolToggle.classList.remove('aktif');
  tombolToggle.setAttribute('aria-expanded', 'false');

  jumlahRiwayatTampil = JUMLAH_RIWAYAT_AWAL;
  renderDaftarRiwayat(komputer);
  document.getElementById('overlayRiwayat').classList.add('tampil');
}

function tutupModalRiwayat() {
  document.getElementById('overlayRiwayat').classList.remove('tampil');
}

function toggleFormRiwayat() {
  const body = document.getElementById('formBodyRiwayat');
  const tombol = document.getElementById('tombolToggleFormRiwayat');
  const sedangTampil = body.classList.toggle('tampil');
  tombol.classList.toggle('aktif', sedangTampil);
  tombol.setAttribute('aria-expanded', sedangTampil);
}

function renderDaftarRiwayat(komputer) {
  const wadah = document.getElementById('daftarRiwayat');
  const tombolMuatLebih = document.getElementById('tombolMuatLebihRiwayat');
  const badge = document.getElementById('badgeJumlahRiwayat');
  const riwayat = komputer.riwayatReparasi || [];

  badge.textContent = riwayat.length === 1 ? '1 laporan' : `${riwayat.length} laporan`;

  if (riwayat.length === 0) {
    wadah.innerHTML = `<p class="riwayat-kosong">📭 Belum ada riwayat reparasi untuk komputer ini.<br>Klik "Tambah Laporan Baru" di bawah untuk mencatat yang pertama.</p>`;
    tombolMuatLebih.style.display = 'none';
    return;
  }

  // Tampilkan yang paling baru duluan (urut berdasarkan tanggal reparasi)
  const terurut = [...riwayat].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const dataTampil = terurut.slice(0, jumlahRiwayatTampil);

  wadah.innerHTML = dataTampil.map(r => `
    <div class="item-riwayat">
      <div class="item-riwayat-header">
        <span class="item-riwayat-tanggal">📅 ${formatTanggalIndo(r.tanggal)}</span>
        <button class="btn-hapus-riwayat" onclick="hapusRiwayatEntry(${komputer.id}, ${r.id})" title="Hapus catatan ini">✕</button>
      </div>
      <p class="item-riwayat-label">Action</p>
      <p class="item-riwayat-action">${r.action || '-'}</p>
      <p class="item-riwayat-label">Hasil Akhir</p>
      <p class="item-riwayat-hasil">${r.hasilAkhir}</p>
    </div>
  `).join('');

  // Tombol "muat lebih banyak" hanya muncul kalau masih ada sisa data
  const sisa = terurut.length - dataTampil.length;
  if (sisa > 0) {
    tombolMuatLebih.style.display = 'block';
    tombolMuatLebih.textContent = `⌄ Tampilkan ${Math.min(sisa, TAMBAHAN_RIWAYAT_PER_KLIK)} laporan lainnya (sisa ${sisa})`;
  } else {
    tombolMuatLebih.style.display = 'none';
  }
}

function muatLebihRiwayat() {
  const idKomputer = parseInt(document.getElementById('formRiwayat').idKomputer.value);
  const komputer = dataTerkini.find(k => k.id === idKomputer);
  if (!komputer) return;

  jumlahRiwayatTampil += TAMBAHAN_RIWAYAT_PER_KLIK;
  renderDaftarRiwayat(komputer);
}

function formatTanggalIndo(tanggalISO) {
  const d = new Date(tanggalISO + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function simpanRiwayat(event) {
  event.preventDefault();
  const form = event.target;
  const idKomputer = parseInt(form.idKomputer.value);

  const data = {
    tanggal: form.tanggal.value,
    action: form.action.value.trim(),
    hasilAkhir: form.hasilAkhir.value.trim(),
  };

  const res = await fetch(`/api/komputer/${idKomputer}/riwayat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ pesan: 'Gagal menyimpan laporan' }));
    alert(error.pesan || 'Gagal menyimpan laporan');
    return;
  }

  await ambilData();
  const komputerTerbaru = dataTerkini.find(k => k.id === idKomputer);
  if (komputerTerbaru) {
    jumlahRiwayatTampil = JUMLAH_RIWAYAT_AWAL; // biar laporan baru yang paling atas selalu kelihatan
    renderDaftarRiwayat(komputerTerbaru);
  }

  form.reset();
  form.idKomputer.value = idKomputer;
  toggleFormRiwayat(); // tutup lagi form-nya setelah berhasil simpan, biar fokus ke daftar
}

async function hapusRiwayatEntry(idKomputer, idRiwayat) {
  const yakin = confirm('Yakin ingin menghapus catatan riwayat ini?');
  if (!yakin) return;

  const res = await fetch(`/api/komputer/${idKomputer}/riwayat/${idRiwayat}`, { method: 'DELETE' });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ pesan: 'Gagal menghapus catatan' }));
    alert(error.pesan || 'Gagal menghapus catatan');
    return;
  }

  await ambilData();
  const komputerTerbaru = dataTerkini.find(k => k.id === idKomputer);
  if (komputerTerbaru) renderDaftarRiwayat(komputerTerbaru);
}

// ---------------------------------------------------------------------
// SINKRON MANUAL DARI GOOGLE SPREADSHEET
// ---------------------------------------------------------------------
async function sinkronDariSheet() {
  const tombol = document.getElementById('tombolSinkron');
  const info = document.getElementById('infoSinkron');

  tombol.disabled = true;
  tombol.textContent = '🔄 Sedang sinkron...';
  info.textContent = '';

  try {
    const res = await fetch('/api/komputer/sinkron-sheet', { method: 'POST' });
    const hasil = await res.json();

    if (!res.ok) {
      info.textContent = hasil.pesan || 'Gagal sinkron dari spreadsheet';
      info.style.color = '#b91c1c';
      return;
    }

    info.textContent = hasil.pesan;
    info.style.color = (hasil.ditambahkan > 0 || hasil.diperbarui > 0) ? '#15803d' : '#6b7280';
    await ambilData();
    await perbaruiInfoSinkronTerakhir();
  } catch (err) {
    info.textContent = 'Gagal menghubungi server untuk sinkron';
    info.style.color = '#b91c1c';
  } finally {
    tombol.disabled = false;
    tombol.textContent = '🔄 Sinkron dari Spreadsheet';
  }
}

// ---------------------------------------------------------------------
// EXPORT CSV — unduh data yang SEDANG TAMPIL (sesuai pencarian/filter
// yang aktif) sebagai file .csv, bisa langsung dibuka di Excel.
// ---------------------------------------------------------------------
function exportKeCSV() {
  const data = dataSetelahFilterDanSortir();

  if (data.length === 0) {
    alert('Tidak ada data untuk diexport.');
    return;
  }

  const header = ['Nama', 'Ruang', 'RAM', 'CPU', 'Status', 'Jumlah Riwayat Reparasi'];
  const bungkusCSV = (teks) => `"${String(teks).replace(/"/g, '""')}"`;

  const baris = data.map(k => [
    k.nama, k.ruang, k.ram, k.cpu, k.status, (k.riwayatReparasi || []).length
  ].map(bungkusCSV).join(','));

  const isiCSV = [header.map(bungkusCSV).join(','), ...baris].join('\r\n');

  // Tambahkan BOM (\uFEFF) supaya Excel membaca karakter dengan benar
  const blob = new Blob(['\uFEFF' + isiCSV], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const tanggalFile = new Date().toISOString().slice(0, 10);

  const a = document.createElement('a');
  a.href = url;
  a.download = `data-komputer-lab-${tanggalFile}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------
// INFO SINKRON TERAKHIR — ambil & tampilkan kapan sinkron (manual
// maupun otomatis dari server) terakhir kali berhasil, supaya info-nya
// tidak hilang walau halaman baru saja di-refresh.
// ---------------------------------------------------------------------
async function perbaruiInfoSinkronTerakhir() {
  try {
    const res = await fetch('/api/komputer/sinkron-sheet/terakhir');
    const hasil = await res.json();
    const elemen = document.getElementById('infoSinkronTerakhir');

    if (!hasil.waktu) {
      elemen.textContent = '';
      return;
    }

    const waktu = new Date(hasil.waktu).toLocaleString('id-ID', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
    elemen.textContent = `Sinkron terakhir: ${waktu}`;
  } catch (err) {
    // Gagal ambil info bukan hal kritis, cukup dibiarkan (tidak mengganggu tampilan lain)
  }
}

// ---------------------------------------------------------------------
// TOGGLE FORM TAMBAH — buka/tutup dengan klik tombol panah
// ---------------------------------------------------------------------
function toggleFormTambah() {
  const body = document.getElementById('formBody');
  const tombol = document.getElementById('tombolToggleForm');
  const sedangTampil = body.classList.toggle('tampil');
  tombol.classList.toggle('aktif', sedangTampil);
  tombol.setAttribute('aria-expanded', sedangTampil);
}

// ---------------------------------------------------------------------
// INISIALISASI HALAMAN
// ---------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  isiPilihanStatus(document.getElementById('statusTambah'), DAFTAR_STATUS[0]);
  perbaruiPilihanFilterStatus();

  document.getElementById('formTambah').addEventListener('submit', tambahData);
  document.getElementById('formEdit').addEventListener('submit', simpanEdit);
  document.getElementById('formRiwayat').addEventListener('submit', simpanRiwayat);
  document.getElementById('tombolBatalEdit').addEventListener('click', tutupModalEdit);
  document.getElementById('tombolTutupRiwayat').addEventListener('click', tutupModalRiwayat);
  document.getElementById('tombolToggleForm').addEventListener('click', toggleFormTambah);
  document.getElementById('tombolToggleFormRiwayat').addEventListener('click', toggleFormRiwayat);
  document.getElementById('tombolMuatLebihRiwayat').addEventListener('click', muatLebihRiwayat);
  document.getElementById('tombolSebelumnya').addEventListener('click', halamanSebelumnya);
  document.getElementById('tombolSelanjutnya').addEventListener('click', halamanSelanjutnya);
  document.getElementById('tombolSinkron').addEventListener('click', sinkronDariSheet);
  document.getElementById('tombolExport').addEventListener('click', exportKeCSV);

  // Pencarian & filter -> reset ke halaman 1 supaya tidak "nyasar" di
  // halaman yang mendadak kosong setelah hasil filter berkurang
  document.getElementById('inputCari').addEventListener('input', (event) => {
    kataKunciCari = event.target.value;
    halamanSekarang = 1;
    renderTabel();
  });
  document.getElementById('filterRuang').addEventListener('change', (event) => {
    filterRuangAktif = event.target.value;
    halamanSekarang = 1;
    renderTabel();
  });
  document.getElementById('filterStatus').addEventListener('change', (event) => {
    filterStatusAktif = event.target.value;
    halamanSekarang = 1;
    renderTabel();
  });

  // Sortir tabel dengan klik judul kolom
  document.querySelectorAll('.th-sortir').forEach(th => {
    th.addEventListener('click', () => urutkanKolom(th.dataset.sort));
  });

  // Klik di luar kotak modal (di area overlay gelap) akan menutup modal
  document.getElementById('overlayEdit').addEventListener('click', (event) => {
    if (event.target.id === 'overlayEdit') tutupModalEdit();
  });
  document.getElementById('overlayRiwayat').addEventListener('click', (event) => {
    if (event.target.id === 'overlayRiwayat') tutupModalRiwayat();
  });

  ambilData();
  perbaruiInfoSinkronTerakhir();
  setInterval(ambilData, 5000); // refresh data otomatis tiap 5 detik
});