# ha-cards

Tarjetas Lovelace propias para Home Assistant, instalables desde Marketplace como
repositorio personalizado (tipo dashboard). Sin dependencias ni paso de build.

## centauri-card.js

Tres tarjetas para la impresora ELEGOO Centauri Carbon 2 con la integración
"Elegoo Printer":

| Tarjeta | Qué enseña |
|---|---|
| `custom:centauri-estado-card` | Cámara en directo con el botón de la luz y el estado («Lista» en reposo). Imprimiendo: progreso, tiempo restante, capa y temperaturas. En reposo: solo las temperaturas. Abajo, una línea con el firmware, la IP y si hay USB. |
| `custom:centauri-canvas-card` | Bandejas A1–A4 de la CANVAS: círculo con el color del filamento, nombre, material, marca y rango de temperatura de la boquilla. La bandeja en uso va marcada; las vacías, como «Vacía». |
| `custom:centauri-impresion-card` | Impresión en curso, pensada para ocupar dos columnas del dashboard: miniatura grande que se va rellenando por capas, fichero, progreso, capa, tiempo transcurrido y restante, hora de fin (con «mañana» o la fecha si acaba otro día), filamento, y los botones pausar o reanudar y parar (este con confirmación). |

### Instalación

1. En Marketplace, añadir este repositorio como repositorio personalizado de tipo
   *Dashboard* e instalar **Centauri Card**.
2. Añadir las tarjetas al dashboard con `type: custom:centauri-…-card`.

### Opciones

Todas son opcionales y valen para las tres tarjetas.

| Opción | Por defecto | Qué hace |
|---|---|---|
| `prefix` | `oficina_centauri_carbon_2` | Parte común de los `entity_id` de la impresora: `sensor.<prefix>_estado_de_impresion`, etc. |
| `entities` | — | Cambia entidades sueltas: `{ clave: entity_id }`. Claves: `status`, `machine`, `progress`, `remaining`, `elapsed`, `end`, `layer`, `layers`, `file`, `error`, `reason`, `nozzle`, `nozzleTarget`, `bed`, `bedTarget`, `box`, `online`, `camera`, `light`, `cover`, `filament`, `canvas`, `activeTray`, `pause`, `resume`, `stop` y, por bandeja (1–4), `aNColor`, `aNName` y `aNType`; para la línea de info, `ip` y `usb`. |
| `title` | `Centauri Carbon 2` | Solo en `centauri-estado-card`: el título de la tarjeta. |
| `show_info` | `true` | Solo en `centauri-estado-card`: la línea de abajo con firmware · IP · USB. Lo que falte se omite. |
| `show_idle` | `false` | Solo en `centauri-impresion-card`: sin impresión en marcha, la tarjeta se oculta; con `true` se queda visible y dice «No hay ninguna impresión en marcha». |

```yaml
type: custom:centauri-estado-card
prefix: oficina_centauri_carbon_2
entities:
  camera: camera.otra_camara
```

La de impresión se oculta sola cuando no hay ninguna impresión en marcha (ni en
error). Si se prefiere que lo decida el dashboard, se puede usar `visibility`:

```yaml
type: custom:centauri-impresion-card
visibility:
  - condition: state
    entity: sensor.oficina_centauri_carbon_2_estado_de_impresion
    state_not: idle
```

### Línea de información (Estado)

- **Firmware:** el `sw_version` del dispositivo de la impresora, del registro de HA
  (`hass.devices`, a partir del dispositivo de `sensor.<prefix>_estado_de_impresion`).
- **IP:** `sensor.<prefix>_ip_address`, tal como la da HA en cada momento.
- **USB:** `binary_sensor.<prefix>_usb_disk_status`, como «USB sí» o «USB no».

### Cómo se lee la miniatura de la impresión

La miniatura de la pieza se parte en tantas franjas horizontales como capas tiene
la impresión (`total_layers`). De abajo arriba, las franjas ya impresas (hasta
`current_layer`) salen en color y el resto en gris apagado; una línea marca la
capa actual. Las franjas se reparten en la altura de la pieza dentro de la imagen
(se mide dónde empieza y acaba lo que no es fondo), no en el cuadro entero. Es una
aproximación: la miniatura es una vista de la pieza, no un corte por capas.

- Mientras la impresora se prepara (activa y aún sin capa), la miniatura sale
  entera en color.
- Sin miniatura (`image.<prefix>_cover_image` en `unknown`), el cuadro se rellena
  con un tono del color principal hasta el mismo punto y dice «Sin miniatura».

### Ejemplo de dashboard

Vista de secciones con Estado y CANVAS a la izquierda e Impresión a la derecha,
ocupando dos columnas:

```yaml
type: sections
max_columns: 3
sections:
  - type: grid
    cards:
      - type: custom:centauri-estado-card
      - type: custom:centauri-canvas-card
  - type: grid
    column_span: 2
    cards:
      - type: custom:centauri-impresion-card
```

A una sola columna (o en el móvil) la de impresión pone la miniatura pequeña a la
izquierda de los datos.

Si la tarjeta no encuentra las entidades, lo dice y nombra la que busca: suele ser
un `prefix` mal puesto.

**Pendiente de comprobar con filamento cargado:** la bandeja en uso sale de
`sensor.<prefix>_active_tray_id`, que se lee como 0-basado (`"00"`–`"03"` = A1–A4).
Cualquier otro valor (`unknown`, `-1`, `255`…) se toma como «ninguna bandeja en
uso». Si la integración resulta contar desde 1, la tarjeta marcará la bandeja
siguiente a la real.

### Servicios de Home Assistant que llama

Solo estos, y solo cuando se pulsa el botón:

| Tarjeta | Servicio | Entidad | Cuándo |
|---|---|---|---|
| `centauri-estado-card` | `light.toggle` | `light.<prefix>_chamber_light` | Botón de la luz, sobre la cámara |
| `centauri-impresion-card` | `button.press` | `button.<prefix>_pause_print` | «Pausar» |
| `centauri-impresion-card` | `button.press` | `button.<prefix>_resume_print` | «Reanudar» |
| `centauri-impresion-card` | `button.press` | `button.<prefix>_stop_print` | «Parar» y, después, «Sí, parar», con una impresión en marcha o en error (si la integración no marca el botón como `unavailable`). El primer clic solo pide confirmación; la confirmación caduca a los 6 s y se cancela con «No parar» o Escape. |

`centauri-canvas-card` no llama a ningún servicio. Ninguna tarjeta inicia
impresiones.

La cámara se pinta con la tarjeta `picture-entity` de HA (`camera_view: live`).

## Desarrollo

`dev/index.html` es una página de pruebas con un `hass` simulado y datos de
ejemplo: imprimiendo, en pausa, en reposo, error, una orden que falla, acaba
mañana o dentro de varios días, desconectada, CANVAS no conectada y sin datos; la
línea de info (y `show_info: false`); e Impresión a una y a dos columnas con el
relleno preparándose, al 30, 42, 70 y 100 % y sin miniatura. Se sirve la raíz del
repo en local y se abre `/dev/`
(`?tema=oscuro` para el tema oscuro):

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Allí `callService` no llama a nada: lo escribe en la consola y simula la
respuesta de la impresora. Los iconos MDI salen como un marcador.
