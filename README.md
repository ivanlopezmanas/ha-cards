# ha-cards

Tarjetas Lovelace propias para Home Assistant, instalables desde Marketplace como
repositorio personalizado (tipo dashboard). Sin dependencias ni paso de build.

## centauri-card.js

Tres tarjetas para la impresora ELEGOO Centauri Carbon 2 con la integración
"Elegoo Printer":

| Tarjeta | Qué enseña |
|---|---|
| `custom:centauri-estado-card` | Cámara en directo con el botón de la luz y el estado. Imprimiendo: progreso, tiempo restante, capa y temperaturas. En reposo: solo las temperaturas. |
| `custom:centauri-canvas-card` | Bandejas A1–A4 de la CANVAS: círculo con el color del filamento, nombre, material, marca y rango de temperatura de la boquilla. La bandeja en uso va marcada; las vacías, como «Vacía». |
| `custom:centauri-impresion-card` | Impresión en curso: miniatura, fichero, progreso, capa, tiempo transcurrido y restante, hora de fin (con «mañana» o la fecha si acaba otro día), filamento, y los botones pausar o reanudar y parar (este con confirmación). |

### Instalación

1. En Marketplace, añadir este repositorio como repositorio personalizado de tipo
   *Dashboard* e instalar **Centauri Card**.
2. Añadir las tarjetas al dashboard con `type: custom:centauri-…-card`.

### Opciones

Todas son opcionales y valen para las tres tarjetas.

| Opción | Por defecto | Qué hace |
|---|---|---|
| `prefix` | `oficina_centauri_carbon_2` | Parte común de los `entity_id` de la impresora: `sensor.<prefix>_estado_de_impresion`, etc. |
| `entities` | — | Cambia entidades sueltas: `{ clave: entity_id }`. Claves: `status`, `machine`, `progress`, `remaining`, `elapsed`, `end`, `layer`, `layers`, `file`, `error`, `reason`, `nozzle`, `nozzleTarget`, `bed`, `bedTarget`, `box`, `online`, `camera`, `light`, `cover`, `filament`, `canvas`, `activeTray`, `pause`, `resume`, `stop` y, por bandeja (1–4), `aNColor`, `aNName` y `aNType`. |
| `title` | `Centauri Carbon 2` | Solo en `centauri-estado-card`: el título de la tarjeta. |

```yaml
type: custom:centauri-estado-card
prefix: oficina_centauri_carbon_2
entities:
  camera: camera.otra_camara
```

La de impresión conviene mostrarla solo cuando hace falta, con `visibility`:

```yaml
type: custom:centauri-impresion-card
visibility:
  - condition: state
    entity: sensor.oficina_centauri_carbon_2_estado_de_impresion
    state_not: idle
```

Si la tarjeta no encuentra las entidades, lo dice y nombra la que busca: suele ser
un `prefix` mal puesto.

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
ejemplo: imprimiendo, en pausa, en reposo, error, acaba mañana o dentro de
varios días, desconectada, CANVAS no
conectada y sin datos. Se sirve la raíz del repo en local y se abre `/dev/`
(`?tema=oscuro` para el tema oscuro):

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Allí `callService` no llama a nada: lo escribe en la consola y simula la
respuesta de la impresora. Los iconos MDI salen como un marcador.
