// =====================================================================
// public/script.js
// Logika di sisi browser (frontend):
//   - Mengambil data dari server (GET /api/komputer) tiap 5 detik
//   - Menampilkan data ke dalam tabel + ringkasan status
//   - Menangani form Tambah data (CREATE)
//   - Menangani tombol Edit + modal Edit (UPDATE)
//   - Menangani tombol Hapus (DELETE)
// =====================================================================

const DAFTAR_STATUS = ['Lancar', 'Lambat', 'Sangat Lambat', 'Rusak'];

let dataTerkini = []; // menyimpan data terakhir yang diambil dari server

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

// ---------------------------------------------------------------------
// READ — ambil data dari server lalu render ulang tampilan
// ---------------------------------------------------------------------
async function ambilData() {
  const res = await fetch('/api/komputer');
  dataTerkini = await res.json();
  renderRingkasan(dataTerkini);
  renderTabel(dataTerkini);
  document.getElementById('waktuUpdate').textContent = new Date().toLocaleTimeString('id-ID');
}

function renderRingkasan(data) {
  document.getElementById('jumlahTotal').textContent = data.length;
  document.getElementById('jumlah-lancar').textContent = data.filter(k => k.status === 'Lancar').length;
  document.getElementById('jumlah-lambat').textContent = data.filter(k => k.status === 'Lambat').length;
  document.getElementById('jumlah-sangat-lambat').textContent = data.filter(k => k.status === 'Sangat Lambat').length;
  document.getElementById('jumlah-rusak').textContent = data.filter(k => k.status === 'Rusak').length;
}

function renderTabel(data) {
  const tbody = document.getElementById('isiTabel');

  if (data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#9ca3af; padding: 24px;">Belum ada data komputer</td></tr>`;
    return;
  }

  tbody.innerHTML = data.map(k => `
    <tr>
      <td data-label="Nama">${k.nama}</td>
      <td data-label="Ruang">${k.ruang}</td>
      <td data-label="RAM">${k.ram}</td>
      <td data-label="CPU">${k.cpu}</td>
      <td data-label="Status"><span class="status ${kelasStatus(k.status)}">${k.status}</span></td>
      <td data-label="Aksi">
        <div class="aksi-tabel">
          <button class="btn-aksi btn-edit" onclick="bukaModalEdit(${k.id})">Edit</button>
          <button class="btn-aksi btn-hapus" onclick="hapusData(${k.id})">Hapus</button>
        </div>
      </td>
    </tr>
  `).join('');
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

  document.getElementById('formTambah').addEventListener('submit', tambahData);
  document.getElementById('formEdit').addEventListener('submit', simpanEdit);
  document.getElementById('tombolBatalEdit').addEventListener('click', tutupModalEdit);
  document.getElementById('tombolToggleForm').addEventListener('click', toggleFormTambah);

  // Klik di luar kotak modal (di area overlay gelap) akan menutup modal
  document.getElementById('overlayEdit').addEventListener('click', (event) => {
    if (event.target.id === 'overlayEdit') tutupModalEdit();
  });

  ambilData();
  setInterval(ambilData, 5000); // refresh data otomatis tiap 5 detik
});
