# Analisis Sentimen Shopee 

## Struktur Folder
```
sentimendashboard/
├── app.py                     ← Server Flask (API + routing)
├── train_model.py             ← Latih model dari CSV
├── requirements.txt
├── data/
│   ├── ulasan_shopee.csv      ← Dataset kamu (GANTI INI)
│   └── metrics.json           ← Otomatis dibuat setelah training
├── vectorizer.pkl             ← Otomatis dibuat setelah training
├── model_nb.pkl               ← Otomatis dibuat setelah training
├── model_svm.pkl              ← Otomatis dibuat setelah training
├── templates/
│   └── index.html
└── static/
    ├── css/style.css
    └── js/script.js
```

## Cara Pakai (3 Langkah)

### Langkah 1 — Install library
```
pip install -r requirements.txt
```

### Langkah 2 — Siapkan dataset CSV
Format CSV k 2 kolom:
```
ulasan,label
Produk bagus banget,Positif
Barang rusak kecewa,Negatif
```
Simpan file di: `data/ulasan_shopee.csv`

Kolom bisa bernama `text` atau `ulasan` — sistem otomatis mendeteksi.
Label bisa `Positif/Negatif` atau `positif/negatif` — tidak case-sensitive.

### Langkah 3 — Training lalu jalankan
```
python train_model.py    ← jalankan SATU KALI
python app.py            ← jalankan setiap mau buka dashboard
```
Buka browser: http://127.0.0.1:5000

## Fitur Dashboard
- 4 Stat Card yang bisa diklik → modal detail
- Analisis teks real-time (NB + SVM)
- Tabel perbandingan metrik
- Chart distribusi & akurasi
- Word Cloud dari dataset
- Preview dataset 20 baris

## API Endpoints
| Method | URL | Fungsi |
|--------|-----|--------|
| GET | /api/stats | Statistik utama |
| GET | /api/dataset | Detail dataset + preview |
| GET | /api/ulasan/positif | List ulasan positif |
| GET | /api/ulasan/negatif | List ulasan negatif |
| GET | /api/models | Detail 2 model ML |
| POST | /predict | Prediksi teks baru |
| GET | /wordcloud | Generate word cloud |
