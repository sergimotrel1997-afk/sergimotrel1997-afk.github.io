#!/usr/bin/env python3
"""Genera el audio de las historias («Escuchar la historia») de un viaje.

  pip install qwen-tts soundfile        (torch vale en versión CPU; y ffmpeg instalado)
  python3 herramientas/generar_audio.py viajes/<id> --modelo Qwen/Qwen3-TTS-12Hz-1.7B-Base [--solo sisters,clava]

Lee viajes/<id>/historias.json y, por cada lugar con «escenas», escribe audio/<lugar>.m4a y guarda en
historias.json: audio (archivo), seg (duración) y, en cada escena, s (segundo en el que empieza).
Modelo Qwen3-TTS 1.7B (Apache 2.0). La voz es herramientas/voces/narrador.wav: una voz inventada con el modelo
VoiceDesign (hombre, castellano de España, tono de podcast de historia); no es de nadie real. --modelo admite también una carpeta.
Sin tarjeta gráfica tarda unas 2,5 veces lo que dura el audio y usa unos 10 GB de memoria.
Solo rehace los audios cuyo texto ha cambiado (hash en «voz»); con --todo, todos. Cada frase se guarda en --cache: si se
corta, sigue donde iba, y para repetir una frase que salió mal basta con borrar su .wav (nombre: <lugar>-<n>-<hash>.wav) y usar --todo.
«pronunciacion» en historias.json corrige cómo se leen algunos nombres (solo en el audio). Este modelo lee bien el inglés:
hace falta sobre todo para el gaélico.
"""
import argparse, hashlib, json, os, re, subprocess, tempfile

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
VOZ = os.path.join(AQUI, "voces", "narrador.wav")
VOZ_TEXTO = "La noche anterior llega la orden. Empiezan antes del amanecer, y muchos escapan hacia las montañas, en plena nevada. Nadie pagó por aquello."
VERSION = "qwen3-tts-1.7b narrador"
HZ, LOTE = 24000, 6
PAUSA_TITULO, PAUSA_ESCENA, PAUSA_FRASE = 0.45, 0.9, 0.2


def decir(txt, pron):
    txt = re.sub(r"(\d)\.(\d{3})\b", r"\1\2", txt)          # 1.022 -> 1022
    txt = re.sub(r"(\d{4})[–-](\d{4})", r"de \1 a \2", txt)  # 1942–1945
    txt = txt.replace("«", "").replace("»", "").replace("’", "'")
    for a in sorted(pron, key=len, reverse=True):
        txt = re.sub(r"(?<!\w)" + re.escape(a) + r"(?!\w)", pron[a], txt)
    return txt


def letras(n):
    """Un año (1000-2099) en letras: 1562 -> mil quinientos sesenta y dos."""
    uni = ("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho "
           "diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve").split()
    dec = "treinta cuarenta cincuenta sesenta setenta ochenta noventa".split()
    cen = "ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos".split()
    out = ["mil" if n < 2000 else "dos mil"]
    c, r = n % 1000 // 100, n % 100
    if c:
        out.append("cien" if c == 1 and not r else cen[c - 1])
    if r:
        out.append(uni[r] if r < 30 else dec[r // 10 - 3] + (" y " + uni[r % 10] if r % 10 else ""))
    return " ".join(out)


def titulo(e, pron):
    """«Época. Título.» con los años en letras: en frases tan cortas el modelo tropieza con las cifras."""
    t = decir(e["f"] + ". " + e["t"] + ".", pron)
    t = re.sub(r"\b(1\d{3}|20\d\d)\b", lambda m: letras(int(m[1])), t)
    t = re.sub(r"^1 de ", "Uno de ", t)
    return t[0].upper() + t[1:]


def trozos(t, tope=350):
    """Junta frases hasta unos 350 caracteres, para que el modelo conserve la entonación sin alargarse."""
    out = [""]
    for f in re.split(r"(?<=[.!?:;]) +", t):
        if out[-1] and len(out[-1]) + len(f) > tope:
            out.append("")
        out[-1] = (out[-1] + " " + f).strip()
    return out


def recorta(x):
    """Quita el silencio del principio y del final, para que las pausas sean siempre iguales."""
    v = np.flatnonzero(np.abs(x) > 0.01)
    return x[max(0, v[0] - HZ // 8):v[-1] + HZ // 8] if len(v) else x


def normal(txt, x):
    """Descarta grabaciones que se quedan cortas o se alargan (el modelo a veces repite o se calla)."""
    seg = len(x) / HZ
    return len(txt) / 24 < seg < len(txt) / 9 + 2.5


def main():
    p = argparse.ArgumentParser()
    p.add_argument("viaje"); p.add_argument("--modelo", required=True)
    p.add_argument("--solo", default=""); p.add_argument("--todo", action="store_true")
    p.add_argument("--cache", default=os.path.join(tempfile.gettempdir(), "voz-cache"))
    p.add_argument("--semilla", type=int, default=1)
    a = p.parse_args()
    ruta = os.path.join(a.viaje, "historias.json")
    H = json.load(open(ruta, encoding="utf-8"))
    pron = H.get("pronunciacion", {})
    os.makedirs(os.path.join(a.viaje, "audio"), exist_ok=True)
    os.makedirs(a.cache, exist_ok=True)
    solo = set(filter(None, a.solo.split(",")))

    plan, falta = [], {}
    for k, h in H["lugares"].items():
        if not h.get("escenas") or (solo and k not in solo):
            continue
        partes = [[titulo(e, pron), decir(e["d"], pron)] for e in h["escenas"]]
        clave = hashlib.sha1(json.dumps([partes, VERSION], ensure_ascii=False).encode()).hexdigest()[:10]
        dest = os.path.join(a.viaje, "audio", k + ".m4a")
        if h.get("voz") == clave and os.path.exists(dest) and not a.todo:
            print(k, "sin cambios")
            continue
        escenas, n = [], 0
        for tit, txt in partes:
            piezas = []
            for t, pausa in ((tit, PAUSA_TITULO), (txt, PAUSA_ESCENA)):
                fr = trozos(t)
                for i, f in enumerate(fr):
                    wav = os.path.join(a.cache, f"{k}-{n:02}-{hashlib.sha1((VERSION + f).encode()).hexdigest()[:8]}.wav")
                    n += 1
                    piezas.append((wav, pausa if i == len(fr) - 1 else PAUSA_FRASE))
                    if not os.path.exists(wav):
                        falta[wav] = f
            escenas.append(piezas)
        plan.append((k, h, clave, dest, escenas))

    import soundfile as sf
    if falta:
        import torch
        from qwen_tts import Qwen3TTSModel
        gpu = torch.cuda.is_available()
        torch.manual_seed(a.semilla)
        m = Qwen3TTSModel.from_pretrained(a.modelo, device_map="cuda:0" if gpu else "cpu", dtype=torch.bfloat16)
        voz = m.create_voice_clone_prompt(ref_audio=VOZ, ref_text=VOZ_TEXTO)
        hechas = 0
        for intento in range(4):
            pend = sorted(falta.items(), key=lambda q: len(q[1]))   # lotes de longitud parecida: menos relleno
            for i in range(0, len(pend), LOTE):
                lote = pend[i:i + LOTE]
                with torch.inference_mode():
                    xs, hz = m.generate_voice_clone(text=[t for _, t in lote], language=["Spanish"] * len(lote),
                                                    voice_clone_prompt=voz, max_new_tokens=int(len(lote[-1][1]) * 1.4) + 60)
                assert hz == HZ
                for (wav, t), x in zip(lote, xs):
                    x = recorta(x)
                    if normal(t, x) or intento == 3:
                        sf.write(wav, x, HZ)
                        del falta[wav]
                        hechas += 1
                        if not normal(t, x):
                            print("REVISAR", wav, flush=True)
                print(f"{hechas} frases hechas, quedan {len(falta)}", flush=True)
            if not falta:
                break

    for k, h, clave, dest, escenas in plan:
        pcm, ini, total = [], [], 0
        for piezas in escenas:
            ini.append(round(total / HZ, 1))
            for wav, pausa in piezas:
                x = np.concatenate([sf.read(wav, dtype="float32")[0], np.zeros(int(HZ * pausa), "float32")])
                pcm.append(x)
                total += len(x)
        with tempfile.TemporaryDirectory() as d:
            tmp = os.path.join(d, "a.wav")
            sf.write(tmp, np.concatenate(pcm), HZ)
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmp, "-af", "loudnorm=I=-17:TP=-1.5", "-ar", str(HZ),
                            "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", dest], check=True)
        for e, s in zip(h["escenas"], ini):
            e["s"] = s
        h.update(audio=f"audio/{k}.m4a", seg=round(total / HZ), voz=clave)
        print(k, h["seg"], "s", flush=True)
    json.dump(H, open(ruta, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
