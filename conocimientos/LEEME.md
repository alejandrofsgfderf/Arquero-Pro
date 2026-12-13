# Carpeta de conocimientos de ARQUERO PRO

Los archivos `.txt` que coloques aquí se cargan **automáticamente** al
compilar la aplicación:

- aparecen en la sección **Biblioteca** como documentos del repositorio;
- se pueden buscar (recuperación de fragmentos con cita al documento);
- el **entrenador IA los incluye en cada consulta a Gemini**.

## Formato de cada archivo

Primeras dos líneas obligatorias:

```
Título: Nombre del documento
Autor: Quién lo escribió
```

Luego el contenido. Ejemplo ya incluido:
`anselmi-referencia-bibliografica.txt` (solo metadatos verificables).

## Añadir el manual de Anselmi

El archivo `Digital_de_FUERZA_POTENCIA_y_ACONDICIONA.pdf` **no estaba en el
repositorio**. Cuando tengas tu copia legal en texto:

```
conocimientos/anselmi-manual.txt
```

y recompila (`npm run build` o `npm run dev`). No lo subas a un repositorio
público sin revisar los derechos de autor del libro; también puedes usar
**Biblioteca → Importar documento** para tenerlo solo en tu navegador.
