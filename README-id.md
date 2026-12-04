# Agentic Lean Coding (ALC) Skills

ALC adalah kumpulan sembilan skill agen yang portabel untuk alur kerja ringan berbasis artefak: klarifikasi → rencana → implementasi → verifikasi → penerimaan. Setiap skill adalah satu folder berisi `SKILL.md` yang bisa dibaca agen mana pun. CLI `alc` tanpa dependensi mengelola catatan proyek di `.alc/` dan menyalin skill ke direktori yang Anda pilih.

## Instal dengan skills CLI

Satu perintah memasang sembilan skill secara global (tanpa path, tanpa langkah tambahan):

```sh
npx skills add https://github.com/mdhb2/alc-skills -g -y
```

Untuk menghapus:

```sh
npx skills remove alcs-ask alcs-build alcs-plan alcs-init alcs-explore alcs-ticket alcs-task-proposal alcs-resume alcs-log -g -y
```

## Instal dengan npx

Sumber: <https://github.com/mdhb2/alc-skills>

Jalankan installer di root proyek Anda:

```sh
npx github:mdhb2/alc-skills init
```

Perintah ini membuat `.alc/` (`config.md`, `tickets/`, `archive/`) dan menulis dua catatan adapter ke `.alc/adapters/` (`opencode.md`, `omp.md`).

Untuk menyalin sembilan skill ke direktori skill agen Anda:

```sh
npx github:mdhb2/alc-skills install-skills --to <direktori-skill-anda>
```

Pin branch, tag, atau commit dengan menambahkannya: `npx github:mdhb2/alc-skills#<ref> init`.

Membutuhkan Node.js 18 atau lebih baru. Tanpa dependensi runtime. Perintah `alc` juga bisa dipanggil lewat `npx github:mdhb2/alc-skills <perintah>`.

### Instal skill secara global

Instal global tidak butuh path. Jalankan:

```sh
npx github:mdhb2/alc-skills install-skills --global
npx github:mdhb2/alc-skills status --global
npx github:mdhb2/alc-skills uninstall --global --yes
```

Tanpa `--to`, skill disalin ke dua direktori skill global yang sudah diverifikasi ALC terhadap dokumentasi masing-masing runtime:

- **OpenCode:** `~/.config/opencode/skills/`
- **OMP:** `<agentDir>/skills/` (default `~/.omp/agent/skills/`; mengikuti `OMP_PROFILE`/`PI_PROFILE` dan `PI_CODING_AGENT_DIR`)

Agen lain tidak tercakup oleh default global. Untuk agen tersebut, berikan direktori yang dibaca agennya: `install-skills --global --to <dir>`. Perintah itu hanya menginstal ke `<dir>`.

Manifest kepemilikan ditulis ke `~/.alc/` (`managed-skills-global-<target>.json`), tidak pernah ke proyek. `--home DIR` mengganti direktori home. `uninstall --global` hanya menghapus file yang masih cocok dengan manifest-nya.

### Di mana menyalin skill

Penyalinan dilakukan manual atau lewat `install-skills --to`. ALC tidak menebak lokasi agen Anda.

- **OpenCode:** proyek `.opencode/skills/` atau global `~/.config/opencode/skills/`.
- **OMP:** proyek `<leluhur>/.omp/skills/` atau global `<agentDir>/skills/` (`<agentDir>` default-nya `~/.omp/agent`; `omp config path` adalah sumber yang berwenang).
- **Agen lain:** gunakan `install-skills --to <dir>` dengan direktori yang dibaca agen Anda.

Mulai ulang atau muat ulang agen setelah menyalin, supaya skill muncul.

## Cara kerjanya

1. **Skill** (`skills/alcs-*/SKILL.md`) memuat alur kerja. Frontmatter hanya berisi `name` dan `description`, sehingga file tetap portabel.
2. **Skill utama** (`alcs-ask`, `alcs-plan`, `alcs-build`) dijalankan berurutan. Tiap skill menyebut apa yang tidak boleh dilakukan dan mengakhiri balasan dengan baris `👉 **Next action:**` yang menyebut satu langkah spesifik berikutnya.
3. **Skill pendukung** (`alcs-init`, `alcs-explore`, `alcs-ticket`, `alcs-task-proposal`, `alcs-resume`, `alcs-log`) dipanggil oleh skill utama bila dibutuhkan.
4. **Catatan** disimpan di `.alc/` proyek Anda: tiket sebagai folder, task di `roadmap.md`, dan satu log per tiket.
5. **Gerbang persetujuan** bersifat eksplisit. Folder task hanya dibuat setelah Anda menyetujui (`alc task create … --yes`). Tiket berpindah ke `doing` atau `done` hanya dengan `--yes`. Tiket hanya bisa selesai jika setiap item `required` di `roadmap.md` sudah `done`.

Langkah berikutnya selalu ditentukan Anda. Skill hanya merekomendasikan dan menunggu; tidak ada skill yang berpindah sendiri.

### Batas penegakan berbasis teks

Skill tidak bisa menegakkan izin secara teknis. Batas tulis (ask dan plan tidak boleh menulis kode, plan hanya boleh menulis di bawah `.alc/`) adalah instruksi dalam bagian stop-condition tiap skill, bukan aturan runtime. Di OMP, aturan `.alc/` juga hanya berupa instruksi. Jika Anda butuh batas teknis, gunakan sistem izin agen Anda sendiri.

### Alur tipikal

```
alcs-ask   → mengklarifikasi permintaan, merekomendasikan alcs-plan jika multi-langkah
alcs-plan  → tiket + roadmap + proposal task (prd.md, intent.md)
            Anda setujui → alc task create <tiket> <nama> --yes
alcs-build → mengimplementasikan task yang disetujui, melaporkan bukti
            Anda terima → tandai task done di roadmap.md
```

Pekerjaan yang terhenti dilanjutkan dengan `alcs-resume`; keputusan dan bukti dicatat dengan `alcs-log`.

## Skill

| Skill | Jenis | Fungsi |
|---|---|---|
| `alcs-ask` | utama | Mengklarifikasi permintaan, mendaftar risiko dan ketidakpastian, dan merekomendasikan langkah terkecil berikutnya. Tidak menulis kode. |
| `alcs-plan` | utama | Menjelajahi kebutuhan, membuat tiket dan roadmap, serta menyusun proposal task untuk persetujuan Anda. Hanya menulis di bawah `.alc/`. |
| `alcs-build` | utama | Mengimplementasikan task yang disetujui dalam lingkup, dan melaporkan file yang berubah, perintah yang dijalankan, dan hasilnya. Bertanya sebelum memperluas lingkup. |
| `alcs-init` | pendukung | Memeriksa atau menyiapkan tata letak `.alc/` dan catatan adapter tanpa mereset data yang ada. |
| `alcs-explore` | pendukung | Menyelidiki permintaan yang belum jelas, membandingkan opsi praktis, dan mencatat temuan di tiket. |
| `alcs-ticket` | pendukung | Membuat, mendaftar, menampilkan, memindahkan, mengarsipkan, atau menghapus tiket. Perubahan status membutuhkan `--yes`. |
| `alcs-task-proposal` | pendukung | Menyusun `prd.md` dan `intent.md` untuk item roadmap yang dipilih. Membuat folder task hanya setelah disetujui. |
| `alcs-resume` | pendukung | Membangun ulang konteks dari `.alc/` dan repo, lalu merangkum yang sudah selesai, sisa, dan hambatan. |
| `alcs-log` | pendukung | Menambahkan entri bertanggal dan faktual (keputusan, bukti, hambatan, langkah berikutnya) ke `log.md` tiket. |

## Referensi CLI

```
alc init                         [--project DIR] [--force]
alc install-skills --to DIR                  [--project DIR] [--force]
alc install-skills --global [--to DIR]       [--home DIR] [--force]
alc status [--global [--home DIR] | --project DIR]
alc uninstall --yes [--global [--home DIR] | --project DIR]
alc ticket create <judul> | list [--status S] | show <ID> | set <ID> <draft|doing|done> [--yes]
          | archive <ID> | delete <ID> --yes
alc task create <ticket-id> <nama> --yes [--requirement required|optional] [--priority low|normal|high]
```

- `init` tidak pernah menimpa catatan adapter yang berbeda kecuali Anda memberi `--force`, yang membuat backup lebih dulu di `.alc/backups/`.
- `install-skills` menyimpan file skill yang berbeda sebagai konflik kecuali `--force` diberikan (backup lebih dulu). Apa yang ditulis dicatat di `.alc/managed-skills.json`.
- `uninstall` hanya menghapus file skill yang masih cocok dengan manifest. Data `.alc/` tetap disimpan.
- Path tujuan menolak traversal `..` dan symlink di dalam pohon yang dikelola.

## Tata letak proyek

```
skills/            sembilan folder SKILL.md (isi paket)
templates/         template tiket, roadmap, prd, intent, log; adapters/ berisi catatan
bin/alc.js         CLI tanpa dependensi
test/cli.test.js   suite node --test
```

## Pengembangan

```sh
npm run check   # node --check bin/alc.js
npm test        # node --test
```

## Status dan batasan

- Diuji dengan `node --test` (15 test) dan instal `npx` dari tarball lokal.
- Belum terverifikasi: apakah OpenCode dan OMP menemukan skill yang disalin dalam sesi yang berjalan. Lihat `docs/OMP-COMPATIBILITY.md` di paket referensi untuk pemeriksaan OMP yang perlu dijalankan.
- Latar belakang desain ada di `docs/agnostic-skills-design.md`; kebutuhan ada di `docs/PRD-agnostic-skills.md`.

## Lisensi

MIT
