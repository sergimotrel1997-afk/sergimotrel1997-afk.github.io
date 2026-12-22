#!/usr/bin/env python3
"""Genera el audio de las historias («Escuchar la historia») de un viaje.

  pip install kokoro-onnx        (y ffmpeg instalado)
  python3 herramientas/generar_audio.py viajes/<id> --modelo /ruta/con/kokoro [--solo sisters,clava]

Lee viajes/<id>/historias.json y, por cada lugar con «escenas», escribe audio/<lugar>.m4a y guarda en
historias.json: audio (archivo), seg (duración) y, en cada escena, s (segundo en el que empieza).
Modelo Kokoro 82M (Apache 2.0), voz española «ef_dora». En la carpeta de --modelo van kokoro-v1.0.onnx y voices-v1.0.bin, de
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 (en pruebas se entendía mejor que las voces de Piper).
Solo rehace los audios cuyo texto ha cambiado (hash en «voz»); con --todo, todos.
«pronunciacion» en historias.json corrige cómo se leen los nombres extranjeros (solo en el audio).
"""
import argparse, hashlib, json, os, re, subprocess, tempfile, wave

import numpy as np

VOZ, VELOCIDAD, HZ = "ef_dora", 0.95, 24000
PAUSA_TITULO, PAUSA_ESCENA = 0.45, 0.9


def decir(txt, pron):
    txt = re.sub(r"(\d)\.(\d{3})\b", r"\1\2", txt)          # 1.022 -> 1022
    txt = re.sub(r"(\d{4})[–-](\d{4})", r"de \1 a \2", txt)  # 1942–1945
    txt = txt.replace("«", "").replace("»", "").replace("’", "'")
    for a in sorted(pron, key=len, reverse=True):
        txt = re.sub(r"(?<!\w)" + re.escape(a) + r"(?!\w)", pron[a], txt)
    return txt


def trozos(t, tope=230):
    """Junta frases hasta unos 230 caracteres: el modelo no admite textos largos y así conserva la entonación."""
    out = [""]
    for f in re.split(r"(?<=[.!?:;]) +", t):
        if out[-1] and len(out[-1]) + len(f) > tope:
            out.append("")
        out[-1] = (out[-1] + " " + f).strip()
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("viaje"); p.add_argument("--modelo", required=True)
    p.add_argument("--solo", default=""); p.add_argument("--todo", action="store_true")
    a = p.parse_args()
    from kokoro_onnx import Kokoro
    voz = Kokoro(os.path.join(a.modelo, "kokoro-v1.0.onnx"), os.path.join(a.modelo, "voices-v1.0.bin"))
    ruta = os.path.join(a.viaje, "historias.json")
    H = json.load(open(ruta, encoding="utf-8"))
    pron = H.get("pronunciacion", {})
    os.makedirs(os.path.join(a.viaje, "audio"), exist_ok=True)
    solo = set(filter(None, a.solo.split(",")))

    def uno(k):
        h = H["lugares"][k]
        partes = [[decir(e["f"] + ". " + e["t"] + ".", pron), decir(e["d"], pron)] for e in h["escenas"]]
        clave = hashlib.sha1(json.dumps([partes, VOZ, VELOCIDAD], ensure_ascii=False).encode()).hexdigest()[:10]
        dest = os.path.join(a.viaje, "audio", k + ".m4a")
        if h.get("voz") == clave and os.path.exists(dest) and not a.todo:
            return k, None
        hz = HZ
        pcm, ini = bytearray(), []
        silencio = lambda s: b"\0\0" * int(hz * s)
        for tit, txt in partes:
            ini.append(round(len(pcm) / 2 / hz, 1))
            for t, pausa in ((tit, PAUSA_TITULO), (txt, PAUSA_ESCENA)):
                for frase in trozos(t):
                    x, _ = voz.create(frase, voice=VOZ, speed=VELOCIDAD, lang="es")
                    pcm += (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes() + silencio(0.15)
                pcm += silencio(pausa)
        with tempfile.NamedTemporaryFile(suffix=".wav") as f:
            with wave.open(f, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(hz); w.writeframes(bytes(pcm))
            f.flush()
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f.name, "-af", "loudnorm=I=-17:TP=-1.5", "-ar", "24000",
                            "-c:a", "aac", "-b:a", "40k", "-movflags", "+faststart", dest], check=True)
        for e, s in zip(h["escenas"], ini):
            e["s"] = s
        h.update(audio=f"audio/{k}.m4a", seg=round(len(pcm) / 2 / hz), voz=clave)
        return k, h["seg"]

    ks = [k for k, h in H["lugares"].items() if h.get("escenas") and (not solo or k in solo)]
    for k in ks:
        k, seg = uno(k)
        print(k, "sin cambios" if seg is None else f"{seg} s", flush=True)
    json.dump(H, open(ruta, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
