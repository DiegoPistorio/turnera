"""Recorta un logo redondo de una captura (por ejemplo, la foto de perfil de Instagram) y lo deja listo
para la demo: WebP con fondo transparente y su versión en base64 para pegar en la plantilla.

Uso:
  python3 recortar-logo.py captura.jpg <centro_x> <centro_y> <radio> <carpeta_salida> [--cuadrado]

  centro_x, centro_y, radio: en píxeles de la captura (mirar la imagen para estimarlos).
  --cuadrado: recorta un cuadrado en vez de un círculo (para logos que no son redondos).

Genera en la carpeta de salida: logo.png, logo.webp y logo.b64.
Necesita Pillow: pip install pillow
"""
import base64
import sys
from pathlib import Path

from PIL import Image, ImageDraw


def main():
    if len(sys.argv) < 6:
        print(__doc__)
        sys.exit(1)
    origen, cx, cy, r, salida = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), Path(sys.argv[5])
    cuadrado = "--cuadrado" in sys.argv
    salida.mkdir(parents=True, exist_ok=True)

    lado = 192
    im = Image.open(origen).convert("RGB")
    recorte = im.crop((cx - r, cy - r, cx + r, cy + r)).resize((lado, lado), Image.LANCZOS)

    # Máscara dibujada en grande y achicada, para que el borde quede suave
    mascara = Image.new("L", (lado * 4, lado * 4), 0)
    dibujo = ImageDraw.Draw(mascara)
    if cuadrado:
        dibujo.rounded_rectangle((0, 0, lado * 4, lado * 4), radius=lado // 2, fill=255)
    else:
        dibujo.ellipse((8, 8, lado * 4 - 8, lado * 4 - 8), fill=255)
    mascara = mascara.resize((lado, lado), Image.LANCZOS)

    logo = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    logo.paste(recorte, (0, 0), mascara)
    logo.save(salida / "logo.png")
    logo.save(salida / "logo.webp", "WEBP", quality=88, method=6)
    (salida / "logo.b64").write_text(base64.b64encode((salida / "logo.webp").read_bytes()).decode())

    # Vista previa sobre gris, para revisar el recorte
    vista = Image.new("RGB", (lado + 20, lado + 20), (60, 60, 60))
    vista.paste(logo, (10, 10), logo)
    vista.save(salida / "logo-vista-previa.png")
    print(f"Listo: {salida}/logo.webp ({(salida / 'logo.webp').stat().st_size} bytes). Revisá logo-vista-previa.png")


if __name__ == "__main__":
    main()
