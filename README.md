# ha-cards

Tarjetas Lovelace propias para Home Assistant, instalables desde Marketplace como
repositorio personalizado (tipo dashboard). Sin dependencias ni paso de build.

## centauri-card.js

Tres tarjetas para la impresora ELEGOO Centauri Carbon 2 con la integración
"Elegoo Printer":

| Tarjeta | Qué enseña |
|---|---|
| `custom:centauri-estado-card` | Cámara en directo con el botón de la luz y el estado («Lista» en reposo). Imprimiendo: progreso, tiempo restante, capa y temperaturas. En reposo: solo las temperaturas. Abajo, una línea con el firmware, la IP y si hay USB. |
| `custom:centauri-canvas-card` | Bandejas A1–A4 de la CANVAS: círculo con el color del filamento, nombre, material, marca y rango de temperatura de la boquilla, y el precio de la bobina en €/kg, editable. La bandeja en uso va marcada; las vacías, como «Vacía». |
| `custom:centauri-impresion-card` | Impresión en curso, pensada para ocupar dos columnas del dashboard: miniatura grande que se va rellenando por capas, fichero, progreso, capa, tiempo transcurrido y restante, hora de fin (con «mañana» o la fecha si acaba otro día), filamento en g, y los botones pausar o reanudar y parar (este con confirmación). Además: las peticiones de los agentes pendientes de OK, con Aprobar y Rechazar; el trabajo aprobado, en solo lectura; y, al acabar, la retirada de la pieza. |

### Instalación

1. En Marketplace, añadir este repositorio como repositorio personalizado de tipo
   *Dashboard* e instalar **Centauri Card**.
2. Añadir las tarjetas al dashboard con `type: custom:centauri-…-card`.

### Opciones

Todas son opcionales y valen para las tres tarjetas.

| Opción | Por defecto | Qué hace |
|---|---|---|
| `prefix` | `oficina_centauri_carbon_2` | Parte común de los `entity_id` de la impresora: `sensor.<prefix>_estado_de_impresion`, etc. |
| `helpers_prefix` | `printer3d` | Parte común de los helpers y scripts de HA para peticiones, trabajo, retirada y precios: `script.<helpers_prefix>_decide`, `input_text.<helpers_prefix>_pending`, etc. (lista abajo). |
| `entities` | — | Cambia entidades sueltas: `{ clave: entity_id }`. Claves: `status`, `machine`, `progress`, `remaining`, `elapsed`, `end`, `layer`, `layers`, `file`, `error`, `reason`, `nozzle`, `nozzleTarget`, `bed`, `bedTarget`, `box`, `online`, `camera`, `light`, `cover`, `filament`, `canvas`, `activeTray`, `pause`, `resume`, `stop` y, por bandeja (1–4), `aNColor`, `aNName`, `aNType` y `aNPrice`; para la línea de info, `ip` y `usb`; de los helpers, `approval`, `decide`, `pending`, `pendingFile`, `pendingTrays`, `pendingSummary`, `pendingThumb`, `jobLeveling`, `jobSpeed`, `jobLight`, `jobTrays`, `jobSummary`, `jobPhase`, `jobRemovalBed`, `jobResult` y `partRemoved`. |
| `title` | `Centauri Carbon 2` | Solo en `centauri-estado-card`: el título de la tarjeta. |
| `show_info` | `true` | Solo en `centauri-estado-card`: la línea de abajo con firmware · IP · USB. Lo que falte se omite. |
| `show_idle` | `false` | Solo en `centauri-impresion-card`: sin impresión en marcha, sin pieza por retirar y sin petición pendiente, la tarjeta se oculta; con `true` se queda visible y dice «No hay ninguna impresión en marcha». |
| `approvers` | — (todos) | Solo en `centauri-impresion-card`: lista de `user_id` de HA que ven Aprobar, Rechazar y «Pieza retirada» y pueden cambiar los ajustes. Sin la opción, se enseñan a todos y es HA quien rechaza a quien no corresponda. Los ids se ponen en el dashboard, no en este repo. |

```yaml
type: custom:centauri-estado-card
prefix: oficina_centauri_carbon_2
entities:
  camera: camera.otra_camara
```

La de impresión se oculta sola cuando no hay ninguna impresión en marcha (ni en
error), ninguna pieza por retirar y ninguna petición pendiente. Si se prefiere que lo decida el dashboard, se puede usar `visibility`:

```yaml
type: custom:centauri-impresion-card
visibility:
  - condition: state
    entity: sensor.oficina_centauri_carbon_2_estado_de_impresion
    state_not: idle
```

### Peticiones pendientes de OK (Impresión)

Cuando un agente pide algo que necesita OK, HA arranca `script.printer3d_approval`
(en `on` mientras espera) y rellena estos `input_text`:

| Helper | Qué lleva |
|---|---|
| `input_text.printer3d_pending` | `<id>\|<agente>\|<acción>`; acción: `request_print`, `request_preheat`, `request_resume` o `request_stop` |
| `input_text.printer3d_pending_file` | El fichero (puede ir vacío) |
| `input_text.printer3d_pending_trays` | Bandejas cargadas que usará, separadas por ` \| `: `T<n> → A<m>: <material> <nombre> <#color>` |
| `input_text.printer3d_pending_summary` | En imprimir, `<min> min · <g> g · … · <coste> €` (con `≈` si es aproximado), según el agente; en las demás, una frase |

- **Imprimir:** la tarjeta lo enseña como la impresión, con la vista previa si la
  hay: quién lo pide, el fichero, las
  bandejas con su color, tiempo, filamento y coste según el agente, y los
  **ajustes** que HA aplicará al aprobar: nivelar la cama
  (`input_boolean.printer3d_job_leveling`), velocidad
  (`input_select.printer3d_job_speed`: Silenciosa, Normal, Rápida y Máxima
  para Silent, Balanced, Sport y Ludicrous) y luz (`input_boolean.printer3d_job_light`). Las bandejas no se
  cambian desde la tarjeta.
- **Vista previa (opcional):** `image.printer3d_pending_thumbnail` (clave
  `pendingThumb`), un PNG que aporta el agente; HA solo comprueba que es PNG. Si
  existe y su imagen carga (aunque el estado sea `unknown`), se ve entera en el
  hueco, ampliada sin suavizar y con el pie «Según el agente». Si no existe o la
  imagen no carga, «Sin vista previa». Si falla, se vuelve a intentar como pronto a
  los 30 s o con otra petición. Una imagen de menos de 16 px (HA la «vacía» con un
  PNG transparente de 1×1) también cuenta como «Sin vista previa». Solo se ve con
  una petición de imprimir pendiente; la URL lleva el estado de la entidad y el id
  de la petición, para que una petición nueva no enseñe la imagen de la anterior.
- **Precalentar, reanudar o parar:** un recuadro con quién lo pide, el fichero y la
  frase, encima de la impresión si la hay.
- **Aprobar** pide confirmación (como Parar) y nombra lo que se va a hacer;
  **Rechazar**, no. Las dos llaman a `script.printer3d_decide` con el id de la
  petición. Si la petición cambia mientras se confirma, la confirmación se anula.
- Con Aprobar pendiente de confirmar, los ajustes no se pueden cambiar.
- Al cerrarse la petición, la tarjeta dice unos segundos cómo acabó («Petición
  rechazada.», «Aprobación enviada: HA ha cerrado la petición.»). Los errores de HA
  `not_owner` y `plate_occupied` salen en castellano.
- Con una pieza por retirar, la tarjeta avisa de que HA rechazará la petición y
  deja Aprobar desactivado.

### Trabajo aprobado y retirada de la pieza (Impresión)

- Con una impresión aprobada, la tarjeta enseña debajo, en solo lectura, las
  bandejas (`input_text.printer3d_job_trays`) y el resumen
  (`input_text.printer3d_job_summary`: fichero, tiempo, gramos, coste, nivelado,
  velocidad y luz). Si la impresora está imprimiendo otro fichero, no lo enseña.
- Al acabar, la tarjeta no se oculta mientras `input_select.printer3d_job_phase`
  esté en `cooling` («Enfriando: cama X °C → sacar por debajo de Y °C», con Y de
  `input_number.printer3d_job_removal_bed`) o en `ready_to_remove` («Lista para
  retirar»). Si `input_text.printer3d_job_result` es `stopped` o `error`, añade
  «revisa y limpia la placa» (también si el resultado es desconocido, con la píldora
  «Acabó»). El botón **Pieza retirada** (con confirmación, que avisa si la cama aún
  está caliente) llama a `script.printer3d_part_removed`; al acabar, la tarjeta dice
  «Placa libre» unos segundos y se oculta.

### Precio de las bobinas (CANVAS)

Cada bandeja cargada lleva un campo con el precio en €/kg
(`input_number.printer3d_aN_price_kg`, de 0 a 200 en pasos de 0,5). Se guarda al
salir del campo o con Intro y lo confirma debajo («Guardado: 24,5 €/kg»; si se ha
redondeado al paso, lo dice). Un valor que no es un número o queda fuera de rango
no se guarda: el campo queda marcado con el motivo. Sin el helper, el campo no sale.

### Estado de la impresión y miniatura

- **Parpadeo del estado.** Con la CC2, durante el precalentado y el nivelado,
  `sensor.<prefix>_estado_de_impresion` vuelve a `idle` cada pocos segundos mientras
  `sensor.<prefix>_estado_actual` sigue en `printing`. Las tarjetas no hacen caso de
  ese `idle` (ni de un estado sin valor) mientras `estado_actual` esté en `printing`
  o `recovery`, o `input_select.printer3d_job_phase` en `printing`. En ese caso enseñan el último
  estado activo visto: Precalentando, Nivelando… La de impresión no se oculta y la
  de Estado no pasa a «Lista».
- **Miniatura en `unknown`.** La integración solo rellena la miniatura cuando
  alguien la pide. Si `image.<prefix>_cover_image` está en `unknown` pero trae
  `entity_picture`, la tarjeta de impresión la pide igualmente mientras hay
  impresión o pieza por retirar. Si carga, la pinta. Si falla, enseña «Sin
  miniatura» y lo vuelve a intentar como pronto a los 30 s, o al cambiar de capa
  o de URL.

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
| `centauri-impresion-card` | `script.printer3d_decide` | — (datos `{rid, decision}`) | «Aprobar» y, después, «Sí, …» (`decision: approve`), o «Rechazar» (`decision: reject`), con una petición pendiente. La confirmación de Aprobar caduca a los 10 s y se cancela con «Cancelar» o Escape. |
| `centauri-impresion-card` | `input_boolean.turn_on` / `input_boolean.turn_off` | `input_boolean.printer3d_job_leveling`, `input_boolean.printer3d_job_light` | Interruptores de nivelado y luz, solo con una petición de imprimir pendiente |
| `centauri-impresion-card` | `input_select.select_option` | `input_select.printer3d_job_speed` | Botones de velocidad, solo con una petición de imprimir pendiente |
| `centauri-impresion-card` | `script.printer3d_part_removed` | — (sin datos) | «Pieza retirada» y, después, «Sí, ya está retirada», mientras la pieza está por retirar |
| `centauri-canvas-card` | `input_number.set_value` | `input_number.printer3d_aN_price_kg` | Al cambiar el precio €/kg de una bandeja |

Con `approvers`, los botones de decidir, «Pieza retirada» y los ajustes solo
funcionan para esos usuarios. Ninguna tarjeta inicia impresiones por su cuenta:
solo aprueban o rechazan peticiones ya validadas por HA.

La cámara se pinta con la tarjeta `picture-entity` de HA (`camera_view: live`).

## Desarrollo

`dev/index.html` es una página de pruebas con un `hass` simulado y datos de
ejemplo: imprimiendo, en pausa, en reposo, error, una orden que falla, acaba
mañana o dentro de varios días, desconectada, CANVAS no conectada (y con precios)
y sin datos; la línea de info (y `show_info: false`); Impresión a una y a dos
columnas con el relleno preparándose, al 30, 42, 70 y 100 % y sin miniatura; y
peticiones de imprimir (1 y 4 bandejas), precalentar y parar, el trabajo aprobado
imprimiendo, la retirada (enfriando, lista, parada, con error), una petición con
la placa ocupada y una vista por quien no está en `approvers`. Se sirve la raíz del
repo en local y se abre `/dev/`
(`?tema=oscuro` para el tema oscuro):

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Allí `callService` no llama a nada: lo apunta en «Servicios llamados», al pie de
la página (y en la consola y `window.__calls`), y simula la respuesta de HA o de
la impresora. Los iconos MDI salen como un marcador.
