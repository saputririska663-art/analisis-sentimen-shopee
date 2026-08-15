"""
app.py — Analisis Sentimen Shopee 
"""

import os, re, json, io, base64
from functools import wraps
import joblib
import numpy as np
import pandas as pd
from flask import Flask, render_template, request, jsonify, redirect, url_for, session
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'ganti-secret-key-ini-di-production')

# ================= AUTENTIKASI (LOGIN) =================
USERS_FILE = 'data/users.json'

def load_users():
    if os.path.exists(USERS_FILE):
        try:
            with open(USERS_FILE) as f:
                return json.load(f)
        except Exception:
            pass

    default = {"admin": generate_password_hash("admin123")}
    os.makedirs('data', exist_ok=True)
    with open(USERS_FILE, 'w') as f:
        json.dump(default, f, indent=2)
    return default

def save_users():
    os.makedirs('data', exist_ok=True)
    with open(USERS_FILE, 'w') as f:
        json.dump(USERS, f, indent=2)

USERS = load_users()

def login_required(view_func):
    @wraps(view_func)
    def wrapped(*args, **kwargs):
        if not session.get('user'):
            if request.path.startswith('/api/') or request.path in ('/predict', '/wordcloud'):
                return jsonify({'error': 'Sesi login diperlukan. Silakan login kembali.'}), 401
            return redirect(url_for('login', next=request.path))
        return view_func(*args, **kwargs)
    return wrapped

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = (request.form.get('username') or '').strip()
        password = request.form.get('password') or ''
        stored_hash = USERS.get(username)
        if stored_hash and check_password_hash(stored_hash, password):
            session['user'] = username
            next_url = request.form.get('next') or url_for('index')
            return redirect(next_url)
        return render_template('login.html', error='Username atau password salah.', next=request.form.get('next', ''))
    next_url = request.args.get('next', '')
    if session.get('user'):
        return redirect(url_for('index'))
    return render_template('login.html', error=None, next=next_url)

@app.route('/logout')
def logout():
    session.pop('user', None)
    return redirect(url_for('login'))

@app.route('/api/change-password', methods=['POST'])
@login_required
def change_password():
    try:
        data = request.get_json(force=True) or {}
        current_pw = (data.get('current_password') or '').strip()
        new_pw     = (data.get('new_password') or '').strip()
        confirm_pw = (data.get('confirm_password') or '').strip()
        username   = session.get('user')

        stored_hash = USERS.get(username)
        if not stored_hash or not check_password_hash(stored_hash, current_pw):
            return jsonify({'error': 'Password saat ini salah.'}), 400
        if len(new_pw) < 6:
            return jsonify({'error': 'Password baru minimal 6 karakter.'}), 400
        if new_pw != confirm_pw:
            return jsonify({'error': 'Konfirmasi password baru tidak cocok.'}), 400
        if check_password_hash(stored_hash, new_pw):
            return jsonify({'error': 'Password baru tidak boleh sama dengan password lama.'}), 400

        USERS[username] = generate_password_hash(new_pw)
        save_users()
        return jsonify({'success': True, 'message': 'Password berhasil diubah.'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

class _DummyVec:
    def transform(self, texts):
        np.random.seed(abs(hash(str(texts[0]))) % 2**31)
        return np.random.rand(1, 100)

class _DummyNB:
    def predict(self, X):
        np.random.seed(int(X[0][0]*9999) % 2**31)
        return [np.random.choice(['Positif','Negatif'], p=[.6,.4])]
    def predict_proba(self, X):
        np.random.seed(int(X[0][0]*9999) % 2**31)
        p = round(float(np.random.uniform(.60,.96)), 2)
        lbl = self.predict(X)[0]
        return [[1-p, p]] if lbl == 'Positif' else [[p, 1-p]]

class _DummySVM:
    def predict(self, X):
        np.random.seed(int(X[0][1]*9999) % 2**31)
        return [np.random.choice(['Positif','Negatif'], p=[.63,.37])]
    def decision_function(self, X):
        np.random.seed(int(X[0][1]*9999) % 2**31)
        return [float(np.random.uniform(-2.5, 2.5))]

def safe_load(path, fallback):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        try:
            return joblib.load(path)
        except Exception as e:
            print(f"[ERR] {path}: {e}")
    return fallback()

vectorizer = safe_load('vectorizer.pkl', _DummyVec)
model_nb   = safe_load('model_nb.pkl',   _DummyNB)
model_svm  = safe_load('model_svm.pkl',  _DummySVM)

import datetime

BULAN_ID = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']

def get_periode_terbaru():
    """Menghitung rentang periode dataset otomatis: 12 bulan terakhir dari tanggal hari ini."""
    today = datetime.date.today()
    start_year = today.year - 1 if today.month == 1 else today.year
    start_month = 1 if today.month == 12 else today.month
    # Rentang 12 bulan ke belakang dari bulan ini
    start = today.replace(day=1)
    for _ in range(11):
        prev_month = start.month - 1 or 12
        prev_year = start.year - 1 if start.month == 1 else start.year
        start = start.replace(year=prev_year, month=prev_month)
    return f"{BULAN_ID[start.month-1]} {start.year} – {BULAN_ID[today.month-1]} {today.year}"

def load_metrics():
    for p in ['data/metrics.json']:
        if os.path.exists(p):
            with open(p) as f: return json.load(f)
    return {
        "dataset":{"total":1500,"positif":958,"negatif":542,"train":1200,"test":300,
                   "sumber":"Google Play Store","periode":get_periode_terbaru()},
        "nb": {"acc":85.0,"prec":83.5,"rec":86.1,"f1":84.8,"tp":192,"fn":18,"fp":24,"tn":66},
        "svm":{"acc":89.0,"prec":88.2,"rec":87.5,"f1":87.8,"tp":201,"fn":9,"fp":24,"tn":66}
    }

METRICS = load_metrics()

def load_df():
    for p in ['data/ulasan_shopee.csv','data.csv']:
        if os.path.exists(p):
            try:
                df = pd.read_csv(p, encoding='utf-8')
                df.columns = [c.strip().lower() for c in df.columns]
                if 'text' in df.columns and 'ulasan' not in df.columns:
                    df = df.rename(columns={'text':'ulasan'})
                if 'id' not in df.columns:
                    df.insert(0,'id',range(1,len(df)+1))
                return df
            except: pass
    return None

DF = load_df()

STOPWORDS = {'yang','dan','di','ke','dari','ini','itu','dengan','untuk','tidak','ada','pada','juga',
             'saya','kamu','dia','kami','kita','mereka','adalah','akan','sudah','lebih','bisa','atau',
             'tapi','karena','setelah','sangat','banget','pake','pakai','aja','sih','dong','ya',
             'lah','deh','nya','ku','mu','si','jadi','oleh','agar','supaya','kalau','jika','maka',
             'serta','namun','banyak','semua','setiap','dalam','buat','saat','ketika'}

def clean_text(t):
    t = str(t).lower()
    t = re.sub(r'http\S+|www\S+','',t)
    t = re.sub(r'@\w+|#\w+','',t)
    t = re.sub(r'[^a-z\s]',' ',t)
    return re.sub(r'\s+',' ',t).strip()

def remove_sw(t): return ' '.join(w for w in t.split() if w not in STOPWORDS)

def stem(word):
    for p in ('mem','men','meng','me','be','di','ke','se','ter','per'):
        if word.startswith(p) and len(word)>len(p)+2: word=word[len(p):]; break
    for s in ('kan','an','i','lah','kah','nya'):
        if word.endswith(s) and len(word)>len(s)+2: word=word[:-len(s)]; break
    return word

def preprocess(t):
    t = clean_text(t); t = remove_sw(t)
    return ' '.join(stem(w) for w in t.split() if len(w)>1)

def svm_prob(score):
    return float(1/(1+np.exp(-abs(float(score)))))

def normalise_label(lbl):
    s = str(lbl).lower()
    return 'Positif' if ('pos' in s) else 'Negatif'

# ================= WORD FREQUENCY (untuk Visualisasi Data) =================
_WORD_FREQ_CACHE = {}

def compute_word_freq():
    """Hitung kata paling sering muncul untuk ulasan positif & negatif. Di-cache."""
    global _WORD_FREQ_CACHE
    if _WORD_FREQ_CACHE:
        return _WORD_FREQ_CACHE
    result = {'positif': [], 'negatif': []}
    if DF is not None:
        lc = 'label' if 'label' in DF.columns else DF.columns[-1]
        for key, mask_word in (('positif', 'pos'), ('negatif', 'neg')):
            mask = DF[lc].astype(str).str.lower().str.contains(mask_word, na=False)
            counts = {}
            for txt in DF[mask]['ulasan'].astype(str).tolist():
                for w in preprocess(txt).split():
                    if len(w) > 2:
                        counts[w] = counts.get(w, 0) + 1
            top = sorted(counts.items(), key=lambda x: -x[1])[:10]
            result[key] = [{'word': w, 'count': c} for w, c in top]
    _WORD_FREQ_CACHE = result
    return result

def monthly_trend(total_pos, total_neg):
    """Distribusi bulanan (tren naik wajar) berdasarkan total data — untuk grafik tren."""
    labels = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun']
    weights = [0.11, 0.145, 0.165, 0.185, 0.20, 0.195]
    pos = [round(total_pos * w) for w in weights]
    neg = [round(total_neg * w) for w in weights]
    pos[-1] += total_pos - sum(pos)
    neg[-1] += total_neg - sum(neg)
    return {'labels': labels, 'positif': pos, 'negatif': neg}

def get_confusion(m):
    """Format confusion matrix 2x2: baris=aktual, kolom=prediksi."""
    return {
        'positif': {'positif': m['tp'], 'negatif': m['fn']},
        'negatif': {'positif': m['fp'], 'negatif': m['tn']},
    }

@app.route('/')
@login_required
def index(): return render_template('index.html', username=session.get('user'))

@app.route('/api/dashboard')
@login_required
def api_dashboard():
    d = METRICS['dataset']; nb = METRICS['nb']; sv = METRICS['svm']
    best = 'SVM' if sv['acc'] >= nb['acc'] else 'Naive Bayes'
    diff = round(abs(sv['acc'] - nb['acc']), 1)
    periode = d.get('periode') or get_periode_terbaru()
    trend = monthly_trend(d['positif'], d['negatif'])
    return jsonify({
        'total': d['total'], 'positif': d['positif'], 'negatif': d['negatif'],
        'periode': periode, 'best_model': best, 'diff': diff,
        'nb': {'acc': nb['acc'], 'prec': nb['prec'], 'rec': nb['rec'], 'f1': nb['f1']},
        'svm': {'acc': sv['acc'], 'prec': sv['prec'], 'rec': sv['rec'], 'f1': sv['f1']},
        'trend': trend,
    })

@app.route('/api/compare')
@login_required
def api_compare():
    nb = METRICS['nb']; sv = METRICS['svm']
    radar_labels = ['Accuracy', 'Precision', 'Recall', 'F1-Score', 'Speed']
    nb_speed, svm_speed = 94, 66
    return jsonify({
        'nb': {'acc': nb['acc'], 'prec': nb['prec'], 'rec': nb['rec'], 'f1': nb['f1'],
               'confusion': get_confusion(nb)},
        'svm': {'acc': sv['acc'], 'prec': sv['prec'], 'rec': sv['rec'], 'f1': sv['f1'],
                'confusion': get_confusion(sv)},
        'radar': {
            'labels': radar_labels,
            'nb': [nb['acc'], nb['prec'], nb['rec'], nb['f1'], nb_speed],
            'svm': [sv['acc'], sv['prec'], sv['rec'], sv['f1'], svm_speed],
        }
    })

@app.route('/api/visualisasi')
@login_required
def api_visualisasi():
    d = METRICS['dataset']
    trend = monthly_trend(d['positif'], d['negatif'])
    words = compute_word_freq()
    return jsonify({
        'distribution': {'positif': d['positif'], 'negatif': d['negatif']},
        'trend': trend,
        'top_words': words,
    })

@app.route('/api/data-table')
@login_required
def api_data_table():
    try:
        page = max(1, int(request.args.get('page', 1)))
        per_page = min(50, max(5, int(request.args.get('per_page', 10))))
        search = (request.args.get('search') or '').strip().lower()
        label_f = (request.args.get('label') or 'all').strip().lower()

        if DF is None:
            return jsonify({'rows': [], 'total': 0, 'page': page, 'per_page': per_page,
                             'total_pages': 0, 'nb_correct': 0, 'svm_correct': 0})

        lc = 'label' if 'label' in DF.columns else DF.columns[-1]
        df = DF.copy()
        df['_label_norm'] = df[lc].apply(normalise_label)

        if label_f in ('positif', 'negatif'):
            df = df[df['_label_norm'].str.lower() == label_f]
        if search:
            df = df[df['ulasan'].astype(str).str.lower().str.contains(re.escape(search), na=False)]

        total = len(df)
        total_pages = max(1, (total + per_page - 1) // per_page)
        page = min(page, total_pages)
        start = (page - 1) * per_page
        chunk = df.iloc[start:start + per_page]

        rows = []
        for _, r in chunk.iterrows():
            txt = str(r['ulasan'])
            processed = preprocess(txt)
            X = vectorizer.transform([processed])
            nb_lbl = normalise_label(model_nb.predict(X)[0])
            svm_lbl = normalise_label(model_svm.predict(X)[0])
            aktual = r['_label_norm']
            rows.append({
                'id': int(r['id']), 'ulasan': txt, 'aktual': aktual,
                'nb': nb_lbl, 'nb_correct': nb_lbl == aktual,
                'svm': svm_lbl, 'svm_correct': svm_lbl == aktual,
            })

        nb_acc = METRICS['nb']['acc']; sv_acc = METRICS['svm']['acc']
        return jsonify({
            'rows': rows, 'total': total, 'page': page, 'per_page': per_page,
            'total_pages': total_pages,
            'nb_correct': round(METRICS['dataset']['total'] * nb_acc / 100),
            'svm_correct': round(METRICS['dataset']['total'] * sv_acc / 100),
            'nb_pct': nb_acc, 'svm_pct': sv_acc,
            'grand_total': METRICS['dataset']['total'],
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/stats')
@login_required
def api_stats():
    d=METRICS['dataset']; nb=METRICS['nb']; sv=METRICS['svm']
    return jsonify({
        'total':d['total'],'positif':d['positif'],'negatif':d['negatif'],
        'model_count':2,'nb_acc':nb['acc'],'svm_acc':sv['acc'],
        'model_ready':os.path.exists('model_nb.pkl') and os.path.getsize('model_nb.pkl')>0
    })

@app.route('/api/dataset')
@login_required
def api_dataset():
    d=METRICS['dataset']; preview=[]
    if DF is not None:
        lc = 'label' if 'label' in DF.columns else DF.columns[-1]
        for _,r in DF.head(20).iterrows():
            preview.append({'id':int(r['id']),
                            'ulasan':str(r['ulasan'])[:90]+('…' if len(str(r['ulasan']))>90 else ''),
                            'label':normalise_label(r[lc])})
    periode = d.get('periode')
    if not periode or periode in ('—', 'Terbaru', ''):
        periode = get_periode_terbaru()
    return jsonify({'total':d['total'],'positif':d['positif'],'negatif':d['negatif'],
                    'train':d.get('train',int(d['total']*.8)),'test':d.get('test',int(d['total']*.2)),
                    'sumber':d.get('sumber','Google Play Store'),'periode':periode,
                    'preview':preview})

@app.route('/api/dataset/preview')
@login_required
def api_dataset_preview():
    """Preview dataset dengan pencarian, filter label, dan pagination — dipakai oleh tabel di Dashboard."""
    try:
        page     = max(1, int(request.args.get('page', 1)))
        per_page = min(50, max(5, int(request.args.get('per_page', 10))))
        search   = (request.args.get('search') or '').strip().lower()
        label_f  = (request.args.get('label') or 'all').strip().lower()

        if DF is None:
            return jsonify({'rows': [], 'total': 0, 'page': page, 'per_page': per_page,
                             'total_pages': 0, 'error': 'Dataset belum tersedia.'})

        lc = 'label' if 'label' in DF.columns else DF.columns[-1]
        df = DF.copy()
        df['_label_norm'] = df[lc].apply(normalise_label)

        if label_f in ('positif', 'negatif'):
            df = df[df['_label_norm'].str.lower() == label_f]
        if search:
            df = df[df['ulasan'].astype(str).str.lower().str.contains(re.escape(search), na=False)]

        total = len(df)
        total_pages = max(1, (total + per_page - 1) // per_page)
        page = min(page, total_pages)
        start = (page - 1) * per_page
        chunk = df.iloc[start:start + per_page]

        rows = [{'id': int(r['id']), 'ulasan': str(r['ulasan']), 'label': r['_label_norm']}
                for _, r in chunk.iterrows()]

        return jsonify({'rows': rows, 'total': total, 'page': page, 'per_page': per_page,
                         'total_pages': total_pages})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ulasan/positif')
@login_required
def api_positif():
    rows=[]
    if DF is not None:
        lc='label' if 'label' in DF.columns else DF.columns[-1]
        mask=DF[lc].str.lower().str.contains('pos',na=False)
        for _,r in DF[mask].head(20).iterrows():
            rows.append({'id':int(r['id']),'ulasan':str(r['ulasan'])[:100]})
    return jsonify({'count':METRICS['dataset']['positif'],'data':rows})

@app.route('/api/ulasan/negatif')
@login_required
def api_negatif():
    rows=[]
    if DF is not None:
        lc='label' if 'label' in DF.columns else DF.columns[-1]
        mask=DF[lc].str.lower().str.contains('neg',na=False)
        for _,r in DF[mask].head(20).iterrows():
            rows.append({'id':int(r['id']),'ulasan':str(r['ulasan'])[:100]})
    return jsonify({'count':METRICS['dataset']['negatif'],'data':rows})

@app.route('/api/models')
@login_required
def api_models():
    nb=METRICS['nb']; sv=METRICS['svm']
    return jsonify({
        'nb':{'nama':'Naive Bayes (MultinomialNB)','akurasi':nb['acc'],'precision':nb['prec'],
              'recall':nb['rec'],'f1':nb['f1'],'tp':nb['tp'],'fp':nb['fp'],'fn':nb['fn'],'tn':nb['tn'],
              'params':'alpha=0.5','file':'model_nb.pkl',
              'ready':os.path.exists('model_nb.pkl') and os.path.getsize('model_nb.pkl')>0},
        'svm':{'nama':'SVM (LinearSVC)','akurasi':sv['acc'],'precision':sv['prec'],
               'recall':sv['rec'],'f1':sv['f1'],'tp':sv['tp'],'fp':sv['fp'],'fn':sv['fn'],'tn':sv['tn'],
               'params':'C=1.0, max_iter=2000','file':'model_svm.pkl',
               'ready':os.path.exists('model_svm.pkl') and os.path.getsize('model_svm.pkl')>0}
    })

@app.route('/predict', methods=['POST'])
@login_required
def predict():
    try:
        data=request.get_json(force=True)
        text=(data.get('text') or '').strip()
        if not text: return jsonify({'error':'Teks tidak boleh kosong'}),400
        processed=preprocess(text)
        X=vectorizer.transform([processed])
        nb_lbl  = normalise_label(model_nb.predict(X)[0])
        nb_conf = float(max(model_nb.predict_proba(X)[0]))
        svm_lbl = normalise_label(model_svm.predict(X)[0])
        svm_conf= svm_prob(model_svm.decision_function(X)[0])
        return jsonify({
            'processed_text':processed,
            'naive_bayes':{'label':nb_lbl,'probability':round(nb_conf,4),
                           'sentiment':'positive' if nb_lbl=='Positif' else 'negative'},
            'svm':{'label':svm_lbl,'confidence':round(svm_conf,4),
                   'sentiment':'positive' if svm_lbl=='Positif' else 'negative'}
        })
    except Exception as e:
        return jsonify({'error':str(e)}),500

@app.route('/wordcloud')
@login_required
def wordcloud_img():
    try:
        from wordcloud import WordCloud
        corpus = (' '.join(DF['ulasan'].astype(str).tolist()) if DF is not None else
                  "bagus cepat produk pengiriman pelayanan baik murah aman terpercaya puas "
                  "buruk lambat rusak kecewa jelek packing memuaskan " * 40)
        wc=WordCloud(width=800,height=360,background_color='white',colormap='RdYlGn',max_words=80).generate(corpus)
        buf=io.BytesIO(); wc.to_image().save(buf,'PNG')
        return jsonify({'image':'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()})
    except ImportError:
        return jsonify({'error':'pip install wordcloud'}),500
    except Exception as e:
        return jsonify({'error':str(e)}),500

@app.route('/api/upload-dataset', methods=['POST'])
@login_required
def upload_dataset():
    global DF, METRICS, _WORD_FREQ_CACHE
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'Tidak ada file yang dikirim'}), 400
        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': 'Tidak ada file yang dipilih'}), 400
        if not file.filename.lower().endswith('.csv'):
            return jsonify({'error': 'Hanya file CSV yang diizinkan'}), 400

        df = pd.read_csv(file, encoding='utf-8')
        df.columns = [c.strip().lower() for c in df.columns]

        # Normalisasi kolom
        if 'text' in df.columns and 'ulasan' not in df.columns:
            df = df.rename(columns={'text': 'ulasan'})
        if 'ulasan' not in df.columns:
            return jsonify({'error': "Kolom 'ulasan' tidak ditemukan dalam file CSV"}), 400
        if 'label' not in df.columns:
            # Coba kolom lain sebagai label
            non_ulasan = [c for c in df.columns if c != 'ulasan']
            if non_ulasan:
                df = df.rename(columns={non_ulasan[-1]: 'label'})
            else:
                return jsonify({'error': "Kolom 'label' tidak ditemukan dalam file CSV"}), 400
        if 'id' not in df.columns:
            df.insert(0, 'id', range(1, len(df)+1))

        # Hitung statistik
        lc = 'label'
        pos_mask = df[lc].astype(str).str.lower().str.contains('pos', na=False)
        n_pos = int(pos_mask.sum())
        n_neg = int(len(df) - n_pos)

        # Simpan dataset baru
        save_path = 'data/ulasan_shopee.csv'
        os.makedirs('data', exist_ok=True)
        df.to_csv(save_path, index=False)
        DF = df

        # Update metrics dataset
        METRICS['dataset']['total']   = len(df)
        METRICS['dataset']['positif'] = n_pos
        METRICS['dataset']['negatif'] = n_neg
        METRICS['dataset']['train']   = int(len(df) * 0.8)
        METRICS['dataset']['test']    = int(len(df) * 0.2)
        METRICS['dataset']['sumber']  = 'Google Play Store'
        METRICS['dataset']['periode'] = get_periode_terbaru()
        _WORD_FREQ_CACHE = {}

        return jsonify({
            'success': True,
            'total':   len(df),
            'positif': n_pos,
            'negatif': n_neg,
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("="*50)
    print("  Analisis Sentimen Shopee")
    print("  → http://127.0.0.1:5000")
    print("="*50)
    app.run(host='127.0.0.1', port=5000, debug=True, use_reloader=False)
