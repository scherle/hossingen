# Erzeugt offline.json (alle Dateien mit Prüfsumme) und setzt die Version in sw.js. Vor jedem Deploy laufen lassen.
import hashlib, json, os, re
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
AUS = {'offline.json', 'sw.js', 'push.js', 'worker.js', 'api.js', 'mail.js', 'zaehler.js', 'social.js', 'gschichtn.js', 'profilbild.js', 'stimme.js', 'neujahr.js', 'stammtisch.js', 'admin.webmanifest', 'wrangler.jsonc', 'README.md', 'admin.html', 'intro.mp4', '.nojekyll', '.assetsignore'}
liste = {}
for wurzel, ordner, dateien in os.walk('.'):
    ordner[:] = [o for o in ordner if not o.startswith('.') and o not in ('functions', 'node_modules')]
    for d in dateien:
        p = os.path.join(wurzel, d)[2:]
        if p in AUS or d.startswith('.') or p.endswith('.mp4'): continue
        liste[p] = hashlib.sha1(open(p, 'rb').read()).hexdigest()[:10]
v = hashlib.sha1(json.dumps(liste, sort_keys=True).encode()).hexdigest()[:10]
json.dump({'v': v, 'dateien': liste}, open('offline.json', 'w'), separators=(',', ':'), sort_keys=True)
s = open('sw.js').read(); s = re.sub(r"const V = '[^']*';", f"const V = '{v}';", s); open('sw.js', 'w').write(s)
print(v, len(liste), 'Dateien', round(sum(os.path.getsize(p) for p in liste) / 1e6, 1), 'MB')
