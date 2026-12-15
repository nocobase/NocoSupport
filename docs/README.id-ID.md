<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/nocosupport-logo-dark.svg">
    <img src="images/nocosupport-logo.svg" width="240" alt="NocoSupport">
  </picture>
</h1>

<p align="center"><strong>Sistem tiket dukungan pelanggan untuk manusia dan agen.</strong></p>

<p align="center">Dukungan pelanggan B2B sumber terbuka · Dibangun di atas NocoBase</p>

<p align="center">
  <a href="../LICENSE.txt"><img src="https://img.shields.io/badge/license-NocoBase-blue" alt="NocoBase License"></a>
  <a href="https://www.nocobase.com"><img src="https://img.shields.io/badge/built%20on-NocoBase-1f6feb" alt="Built on NocoBase"></a>
</p>

<p align="center">
  <a href="../README.MD">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja-JP.md">日本語</a> · <a href="README.ko-KR.md">한국어</a> · <a href="README.de-DE.md">Deutsch</a> · <a href="README.fr-FR.md">Français</a> · <a href="README.es-ES.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.ru-RU.md">Русский</a> · <strong>Bahasa Indonesia</strong> · <a href="README.vi-VN.md">Tiếng Việt</a>
</p>

NocoSupport adalah sistem dukungan pelanggan sumber terbuka untuk perusahaan yang pelanggannya adalah bisnis, dibangun di atas [NocoBase](https://www.nocobase.com). Tiket masuk dari email, portal tiket pelanggan, formulir web, sistem milik pelanggan Anda sendiri, dan aplikasi chat yang sudah mereka gunakan. Agen memilahnya, menelusuri setiap tiket, dan menyusun draf balasan. Tim Anda yang memutuskan apa yang dikirim, dan ketentuan layanan tiap pelanggan yang menentukan tenggat waktunya.

https://github.com/user-attachments/assets/9d9c7596-150f-459d-a459-68386d34f962

## Fitur

- **Semua saluran dalam satu linimasa.** Kotak surat dukungan (Gmail, Microsoft 365, atau server IMAP/SMTP apa pun), portal tiket pelanggan bawaan, formulir web, API untuk sistem milik pelanggan Anda, serta grup dan obrolan di Slack, Discord, Microsoft Teams, WhatsApp, Feishu / Lark, dan WeChat Customer Service. Setiap grup atau obrolan terikat pada satu perusahaan; setiap pesan masuk ke linimasa tiket, dan balasan kembali lewat jalur asalnya.
- **Dipilah begitu tiba.** Tiket baru diberi tag dan prioritas, SLA-nya ditetapkan, dan diteruskan ke orang yang tepat menurut aturan penugasan Anda. Tiket tentang masalah yang sama dikelompokkan, sehingga satu jawaban sampai ke semuanya.
- **Ditelusuri sebelum ada yang membukanya.** Agen membaca tiket, basis pengetahuan Anda, tiket serupa, dan, jika Anda izinkan, repositori GitHub Anda, lalu meninggalkan catatan berisi temuannya beserta sumbernya.
- **Ringkasan dan langkah berikutnya.** Setiap tiket dibuka dengan inti persoalannya sejauh ini dan satu hal yang perlu dilakukan berikutnya, yang terus diperbarui seiring percakapan berjalan.
- **Balasan disusun dari pengetahuan Anda.** Draf mengutip artikel yang dipakainya, dan tidak ada yang terkirim sampai seseorang mengirimnya. Aktifkan balasan otomatis untuk pertanyaan yang sudah dijawab basis pengetahuan Anda. Pesan dan balasan diterjemahkan dua arah, sehingga setiap pelanggan dijawab dalam bahasanya sendiri.
- **Ketentuan layanan yang menentukan tenggat.** Katalog layanan memuat setiap layanan beserta jam kerjanya dan target respons pertama, respons berikutnya, dan penyelesaian per prioritas. Layanan sebuah perusahaan mengikuti masa berlakunya, tenggat setiap tiket dihitung dari sana, dan peringatan muncul sebelum terjadi pelanggaran.
- **Pekerjaan di luar tiket.** Tugas untuk rekan kerja, persetujuan, dan tautan yang mengikuti issue di GitHub, Linear, Jira, dan NocoBase Studio: tiket menunggu apa yang dibutuhkannya dan berlanjut setelah selesai. Tiket baru, terlambat, dan belum ditugaskan dikirim ke saluran chat tim Anda.
- **Pengetahuan yang terus bertambah.** Tulis artikel, impor dokumentasi produk Anda, dan terbitkan pusat bantuan untuk pelanggan. Wawasan mingguan merangkum apa yang ditanyakan pelanggan, dan celah pengetahuan menunjukkan apa yang tidak bisa dijawab agen.
- **Dapat disesuaikan.** Metode setiap agen adalah keterampilan yang bisa Anda baca dan ubah, dengan evaluasi yang menunjukkan kinerjanya pada kasus nyata. Alur kerja, peran, dan izin Anda yang mengatur, dan kodenya terbuka, sehingga agen pemrograman bisa mengubah sisanya.
- **Di-hosting sendiri.** Data Anda tetap di server Anda, dengan model pilihan Anda: DeepSeek, OpenAI, Claude, Gemini, Qwen, dan lainnya. 12 bahasa antarmuka.

## Mulai cepat

### 1. Instal

**Dengan Docker.** Satu perintah, di Linux, macOS, atau Windows (di WSL) yang sudah terpasang Docker. Perintah ini menjalankan NocoSupport bersama PostgreSQL dan menyimpan semuanya di `~/.nocosupport`:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh
```

Untuk mencobanya dengan data contoh:

```bash
curl -fsSL https://raw.githubusercontent.com/nocobase/NocoSupport/main/scripts/get-nocosupport/install.sh | sh -s -- --sample-data
```

Opsi lain juga ditulis setelah `sh -s --`. Menjalankan perintah yang sama lagi akan memperbarui ke rilis terbaru, setelah mencadangkan data; `--help` menampilkan opsi lainnya. Penginstal berbahasa Inggris (atau Tionghoa Sederhana dengan `--lang zh-CN`) dan NocoSupport dimulai dalam bahasa itu; setiap orang bisa beralih ke bahasa Indonesia di menu akun.

**Dengan agen pemrograman.** Cara termudah untuk mendapatkan kode sumbernya. Buka Claude Code, Codex, atau Cursor di folder tempat NocoSupport akan diletakkan, lalu berikan salah satu perintah ini.

Untuk mencobanya dengan data contoh:

```text
Instal NocoSupport dari https://github.com/nocobase/NocoSupport, lalu jalankan dengan data contoh, mengikuti AGENTS.md dan README-nya. Data contoh tidak tersedia dalam Bahasa Indonesia, jadi biarkan bahasa Inggris sebagai bahasa default.
```

Untuk penggunaan sungguhan, pada database baru tanpa data contoh:

```text
Instal NocoSupport dari https://github.com/nocobase/NocoSupport, jadikan Bahasa Indonesia sebagai bahasa default, lalu jalankan tanpa data contoh, mengikuti AGENTS.md dan README-nya.
```

**Secara manual.** Anda memerlukan Node.js 24 atau lebih baru dan pnpm 11 (`corepack enable`). Data disimpan dalam file SQLite secara default; PostgreSQL dan MySQL juga bisa dipakai.

```bash
git clone https://github.com/nocobase/NocoSupport.git
cd NocoSupport
pnpm install
pnpm nocobase config init --dialect sqlite
APP_SAMPLE_DATA=true pnpm dev
```

Bahasa default adalah bahasa Inggris. Untuk menggantinya ke bahasa Indonesia, jalankan `pnpm nocobase config set i18n.defaultLocale=id-ID` sebelum `pnpm dev` yang pertama. Setiap orang juga bisa mengganti bahasanya sendiri di menu akun.

`APP_SAMPLE_DATA=true` menambahkan data contoh pada start pertama: tim dukungan sebuah vendor perangkat lunak dengan perusahaan pelanggan dan kontaknya, layanan, tiket dari setiap kanal, tugas, persetujuan, dan artikel pengetahuan, serta koneksi demo ke aplikasi chat yang tidak pernah menjangkau platform sungguhan. Data ini dalam bahasa Mandarin Sederhana bila bahasa bawaan adalah Mandarin, dan dalam bahasa Inggris bila bukan. Data ini ditambahkan sekali, dan start berikutnya membiarkannya apa adanya; saat mulai sungguhan, jalankan tanpa variabel ini pada database baru.

### 2. Masuk

Dengan Docker, buka alamat yang ditampilkan penginstal di akhir, lalu masuk dengan akun dan kata sandi yang ditunjukkannya. Jika tidak, buka alamat `Local:` yang dicetak `pnpm dev`, biasanya `http://127.0.0.1:13000/main/`, lalu masuk sebagai `nocobase` dengan kata sandi `admin123`. Ganti kata sandi sebelum orang lain bisa mengakses aplikasi.

### 3. Siapkan model AI

Tambahkan layanan model beserta kuncinya di **Pengaturan sistem → AI → Model**, seperti DeepSeek, OpenAI, Claude, Gemini, atau Qwen. Agen memerlukannya; semua fitur lain berjalan tanpanya.

[Dokumentasi NocoSupport](https://docs.nocobase.com/apps/support/) (bahasa Inggris) menjelaskan tiket, pelanggan dan layanannya, kanal, basis pengetahuan, agen, dan pengaturan. Untuk penggunaan nyata, lihat [Deploy with Docker](https://docs.nocobase.com/apps/support/docker) (opsi penginstal, akses dari komputer lain, pembaruan, dan penghapusan) atau [Deploy from the source code](https://docs.nocobase.com/apps/support/deploy-from-source); untuk mengubah kode, lihat [Developing NocoSupport](development.md) (bahasa Inggris).

## Lisensi

NocoSupport dibangun di atas NocoBase dan dirilis di bawah [Lisensi NocoBase](../LICENSE.txt).
