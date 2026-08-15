
import os, re, json
import pandas as pd, joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.svm import LinearSVC
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score,precision_score,recall_score,f1_score,confusion_matrix

# ── CONFIG ── ganti sesuai CSV kamu ──────────────────────
CSV_PATH  = 'data/ulasan_shopee.csv'
TEXT_COL  = 'ulasan'    # kolom teks  (atau 'text','review')
LABEL_COL = 'label'     # kolom label (atau 'sentiment')
POS_VALUE = 'Positif'   # nilai positif di kolom label
# ─────────────────────────────────────────────────────────

STOPWORDS={'yang','dan','di','ke','dari','ini','itu','dengan','untuk','tidak','ada','pada',
           'juga','saya','kamu','dia','kami','kita','mereka','adalah','akan','sudah','lebih',
           'bisa','atau','tapi','karena','setelah','sangat','banget','pake','pakai','aja',
           'sih','dong','ya','lah','deh','nya','ku','mu','si','jadi','oleh','agar','supaya',
           'kalau','jika','maka','serta','namun','banyak','semua','setiap','dalam','buat'}

def clean(t):
    t=str(t).lower()
    t=re.sub(r'http\S+|www\S+','',t)
    t=re.sub(r'[^a-z\s]',' ',t)
    t=re.sub(r'\s+',' ',t).strip()
    return ' '.join(w for w in t.split() if w not in STOPWORDS and len(w)>1)

if not os.path.exists(CSV_PATH):
    raise FileNotFoundError(f"File tidak ditemukan: {CSV_PATH}")

df=pd.read_csv(CSV_PATH,encoding='utf-8')
df.columns=[c.strip().lower() for c in df.columns]
if 'text' in df.columns and TEXT_COL not in df.columns: TEXT_COL='text'

print(f"Dataset: {len(df)} baris"); print(df[LABEL_COL].value_counts())
df['bersih']=df[TEXT_COL].apply(clean)
df=df[df['bersih'].str.strip()!='']
X,y=df['bersih'].values,df[LABEL_COL].str.strip().values

X_train,X_test,y_train,y_test=train_test_split(X,y,test_size=0.2,random_state=42,stratify=y)
vec=TfidfVectorizer(max_features=3000,ngram_range=(1,2),sublinear_tf=True)
Xtr=vec.fit_transform(X_train); Xte=vec.transform(X_test)

nb=MultinomialNB(alpha=0.5); nb.fit(Xtr,y_train); y_nb=nb.predict(Xte)
svm=LinearSVC(C=1.0,max_iter=2000,random_state=42); svm.fit(Xtr,y_train); y_sv=svm.predict(Xte)

def get_m(yt,yp):
    classes=sorted(set(yt))
    pos=POS_VALUE if POS_VALUE in classes else classes[-1]
    neg=[c for c in classes if c!=pos]
    neg_lbl=neg[0] if neg else pos
    cm=confusion_matrix(yt,yp,labels=[pos,neg_lbl])
    tp,fn,fp,tn=int(cm[0,0]),int(cm[0,1]),int(cm[1,0]),int(cm[1,1])
    return dict(acc=round(accuracy_score(yt,yp)*100,2),
                prec=round(precision_score(yt,yp,pos_label=pos,zero_division=0)*100,2),
                rec=round(recall_score(yt,yp,pos_label=pos,zero_division=0)*100,2),
                f1=round(f1_score(yt,yp,pos_label=pos,zero_division=0)*100,2),
                tp=tp,fn=fn,fp=fp,tn=tn)

m_nb=get_m(y_test,y_nb); m_svm=get_m(y_test,y_sv)
print(f"\nNB  → Akurasi: {m_nb['acc']}%  F1: {m_nb['f1']}%")
print(f"SVM → Akurasi: {m_svm['acc']}%  F1: {m_svm['f1']}%")

joblib.dump(vec,'vectorizer.pkl'); joblib.dump(nb,'model_nb.pkl'); joblib.dump(svm,'model_svm.pkl')
pos_count=int((df[LABEL_COL].str.strip()==POS_VALUE).sum())
os.makedirs('data',exist_ok=True)
with open('data/metrics.json','w') as f:
    json.dump({'dataset':{'total':len(df),'positif':pos_count,'negatif':len(df)-pos_count,
                          'train':len(X_train),'test':len(X_test),
                          'sumber':'Google Play Store','periode':'2024-2025'},
               'nb':m_nb,'svm':m_svm},f,indent=2)
print("\n✅ Berhasil! Sekarang jalankan: python app.py")
