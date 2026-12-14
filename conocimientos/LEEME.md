# Carpeta de conocimientos de ARQUERO PRO

Los archivos `.txt` que estén aquí se cargan **automáticamente** al compilar
la aplicación:

- aparecen en la sección **Biblioteca** como documentos del repositorio;
- se pueden buscar por relevancia (fragmento + libro + página);
- el **entrenador IA** incluye en cada consulta a Gemini los fragmentos más
  relevantes y pasajes clave, y exige citar con libro y página;
- el **borrador local** (sin IA) aplica los principios de los libros y
  muestra las citas con libro y página.

## Formato de cada archivo

Primeras líneas de cabecera:

```
Título: Nombre del documento
Autor: Quién lo escribió
Nota: (opcional; p. ej. aviso de OCR)
```

Y dentro del cuerpo, los marcadores de página con este formato exacto:

```
[página N]
```

Ese marcador es lo que permite citar con página verificable. La página se toma
del propio texto: **nunca se escribe una página a mano sin localizarla**.

## Libros de Horacio E. Anselmi incluidos

| Archivo de texto | Libro | Origen |
| --- | --- | --- |
| `anselmi-manual-fuerza-potencia.txt` | Manual de Fuerza, Potencia y Acondicionamiento Físico | texto extraído de `Manual-Fuerza-y-Potencia-Anselmi.pdf` |
| `anselmi-actualizaciones-potencia.txt` | Actualizaciones sobre entrenamiento de la potencia | texto extraído de `anselmi-horacio-e-actualizaciones-sobre-entrenamiento-de-la-potencia_compress.pdf` |
| `anselmi-cantidad-de-calidad.txt` | Cantidad de Calidad (el arte de la preparación física, 2011) | **OCR** de `horacio-anselmi-cantidad-de-calidad_compress.pdf` (PDF escaneado) |

`anselmi-referencia-bibliografica.txt` conserva la ficha bibliográfica
verificable (ISBN 950-43-7504-9, fuentes consultadas).

## Avisos importantes

- **Derechos de autor.** Los tres libros y sus textos son obra protegida de
  Horacio E. Anselmi. Están en este repositorio público porque fueron
  aportados por el responsable del proyecto; revísalo antes de redistribuirlos.
- **OCR del tercer libro.** El texto de *Cantidad de Calidad* se obtuvo por
  reconocimiento óptico: no tiene tildes y puede tener errores menores
  (palabras pegadas, nombres mal leídos). Por eso la app lo localiza por
  texto «compactado» (sin espacios ni tildes) y **no** se usa para citas
  literales extensas, sino para fundamentar y localizar pasajes.
- **Los PDF (42 MB) no se empaquetan en la aplicación**: el empaquetado solo
  toma los `.txt` de esta carpeta. Los PDF quedan como respaldo del texto.
- Si un pasaje no se encuentra en el texto, la app **no lo cita** y las citas
  que no correspondan a una página real se descartan automáticamente.
